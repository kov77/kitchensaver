import argparse
import csv
import collections
import hashlib
import json
import os
import re
import sys

NUTRIENT_IDS = {1008: 'energyKcal', 1003: 'proteinG', 1004: 'fatG', 1005: 'carbsG'}
ATWATER_SPECIFIC = 2048
ATWATER_GENERAL = 2047
CUP_ML = 236.588
CUP_LABEL = re.compile(r'^(cup|cup, fluid.*|serving 1 cup)$')
LIQUID_KEYS = {
    'milk', 'cream', 'olive_oil', 'veg_oil', 'sesame_oil', 'honey', 'maple_syrup', 'soy_sauce',
    'fish_sauce', 'vinegar_rice', 'vinegar_red_wine', 'vinegar_balsamic', 'broth_veg', 'broth_chicken',
    'broth_beef', 'coconut_milk', 'vanilla', 'mayonnaise', 'yogurt_greek', 'tomatoes_canned', 'salsa',
    'salsa_verde', 'enchilada_sauce', 'bbq_sauce',
}
DATASETS = {
    'SR': {
        'dir': 'FoodData_Central_sr_legacy_food_csv_2018-04',
        'zip': 'FoodData_Central_sr_legacy_food_csv_2018-04.zip',
        'release': 'April 2018 (final SR Legacy release), FDC publication 2019-04-01',
    },
    'FOUNDATION': {
        'dir': 'FoodData_Central_foundation_food_csv_2025-12-18',
        'zip': 'FoodData_Central_foundation_food_csv_2025-12-18.zip',
        'release': 'December 2025 (Foundation Foods)',
    },
}
ALLERGEN_BASIS = 'TYPICAL_FORMULATION'


def read_csv(path):
    with open(path, encoding='utf-8', newline='') as handle:
        yield from csv.DictReader(handle)


def sha256_of(path):
    digest = hashlib.sha256()
    with open(path, 'rb') as handle:
        for block in iter(lambda: handle.read(1 << 20), b''):
            digest.update(block)
    return digest.hexdigest()


def load_dataset(root, tag, ids):
    base = os.path.join(root, DATASETS[tag]['dir'])
    foods, nutrients, portions = {}, collections.defaultdict(dict), collections.defaultdict(list)
    wanted = set(ids)
    for row in read_csv(os.path.join(base, 'food.csv')):
        fdc = int(row['fdc_id'])
        if fdc in wanted:
            foods[fdc] = row
    for row in read_csv(os.path.join(base, 'food_nutrient.csv')):
        if not row['fdc_id'] or not row['nutrient_id']:
            continue
        fdc, nutrient = int(row['fdc_id']), int(row['nutrient_id'])
        if fdc in wanted and (nutrient in NUTRIENT_IDS or nutrient in (ATWATER_GENERAL, ATWATER_SPECIFIC)):
            if nutrient in nutrients[fdc]:
                sys.exit(f'duplicate nutrient {nutrient} for fdc id {fdc}')
            nutrients[fdc][nutrient] = row
    for row in read_csv(os.path.join(base, 'food_portion.csv')):
        if row['fdc_id'] and int(row['fdc_id']) in wanted:
            portions[int(row['fdc_id'])].append(row)
    return foods, nutrients, portions


def load_derivations(root):
    base = os.path.join(root, DATASETS['SR']['dir'])
    derivations = {int(r['id']): r['description'] for r in read_csv(os.path.join(base, 'food_nutrient_derivation.csv'))}
    units = {int(r['id']): r['name'] for r in read_csv(os.path.join(base, 'measure_unit.csv'))}
    return derivations, units


def nutrient_record(row, derivations, label=None):
    derivation_id = int(row['derivation_id']) if row['derivation_id'] else None
    derivation = derivations.get(derivation_id)
    if derivation_id is not None and derivation is None:
        sys.exit(f'derivation id {derivation_id} is not in the derivation table')
    samples = int(row['data_points']) if row['data_points'] else None
    if label:
        derivation = f'{label}' + (f'; {derivation}' if derivation else '')
    return {
        'amount': float(row['amount']),
        'derivation': derivation,
        'samples': samples if samples and samples > 0 else None,
    }


def energy_record(rows, derivations):
    if 1008 in rows:
        return nutrient_record(rows[1008], derivations), None
    for nutrient_id, label in ((ATWATER_SPECIFIC, 'Energy (Atwater Specific Factors)'), (ATWATER_GENERAL, 'Energy (Atwater General Factors)')):
        if nutrient_id in rows:
            record = nutrient_record(rows[nutrient_id], derivations, f'{label}; FDC gives no Energy value (nutrient 1008) for this food')
            return record, label
    return {'amount': None, 'derivation': None, 'samples': None}, None


def portion_units(portions, units):
    result, seen = [], set()
    for row in portions:
        try:
            amount = float(row['amount']) if row['amount'] else None
            grams = float(row['gram_weight']) if row['gram_weight'] else None
        except ValueError:
            continue
        if not amount or not grams or amount <= 0 or grams <= 0:
            continue
        unit_id = int(row['measure_unit_id']) if row['measure_unit_id'] else None
        label = (row['modifier'] or row['portion_description'] or (units.get(unit_id) if unit_id and unit_id != 9999 else '') or '').strip().lower()
        if not label or len(label) > 80 or label in seen:
            continue
        seen.add(label)
        result.append({'unit': label, 'gramsPerUnit': round(grams / amount, 3), 'amount': amount, 'unitDescription': row['modifier'] or row['portion_description'] or units.get(unit_id)})
    return result


PROCESSED_WHOLE_KEYS = {'salmon_smoked'}
SAFETY_CLASS_BY_KEY = {
    'chicken_breast': 'POULTRY', 'chicken_thigh': 'POULTRY', 'turkey_ground': 'GROUND_POULTRY',
    'beef_ground': 'GROUND_MEAT', 'pork_ground': 'GROUND_MEAT', 'lamb_ground': 'GROUND_MEAT', 'pork_sausage': 'GROUND_MEAT',
    'beef_sirloin': 'WHOLE_CUT_RED_MEAT', 'beef_chuck': 'WHOLE_CUT_RED_MEAT', 'beef_flank': 'WHOLE_CUT_RED_MEAT',
    'pork_shoulder': 'WHOLE_CUT_RED_MEAT', 'pork_tenderloin': 'WHOLE_CUT_RED_MEAT',
    'salmon': 'FISH_SEAFOOD', 'cod': 'FISH_SEAFOOD', 'shrimp': 'FISH_SEAFOOD', 'egg': 'EGGS',
}
EXCLUDES_VEGETARIAN = (set(SAFETY_CLASS_BY_KEY) - {'egg'}) | {
    'salmon_canned', 'salmon_smoked', 'tuna_canned', 'chicken_cooked', 'turkey_deli', 'broth_chicken',
    'broth_beef', 'fish_sauce', 'caesar_dressing', 'kimchi', 'curry_paste_green',
}
EXCLUDES_VEGAN = EXCLUDES_VEGETARIAN | {
    'egg', 'egg_noodles', 'honey', 'butter', 'milk', 'parmesan', 'cheddar', 'yogurt_greek', 'feta', 'mozzarella',
    'cream', 'jack_cheese', 'cream_cheese', 'paneer', 'queso_fresco', 'ricotta', 'mayonnaise', 'pesto', 'granola',
    'gnocchi', 'curry_roux',
}


def allergen_metadata(c0, form):
    codes = c0['allergens']
    if c0['composition'] == 'W':
        processed = form in ('CANNED_DRAINED', 'CANNED_WITH_LIQUID') or c0['key'] in PROCESSED_WHOLE_KEYS
        return {'status': 'KNOWN', 'evidence': 'FORMULATION' if processed else 'INHERENT', 'allergens': codes, 'mayContain': [], 'otherAllergenLabels': []}
    return {
        'status': 'UNKNOWN',
        'reason': 'BRAND_DEPENDENT',
        'possibleAllergens': [{'code': code, 'basis': ALLERGEN_BASIS} for code in codes],
    }


def check_ranges(key, nutrients):
    values = {name: record['amount'] for name, record in nutrients.items()}
    problems = []
    if values['energyKcal'] is not None and not 0 <= values['energyKcal'] <= 900:
        problems.append('energy out of range')
    for name in ('proteinG', 'fatG', 'carbsG'):
        if values[name] is not None and not 0 <= values[name] <= 100:
            problems.append(f'{name} out of range')
    if sum(values[name] or 0 for name in ('proteinG', 'fatG', 'carbsG')) > 101:
        problems.append('macro sum above 101')
    return [f'{key}: {text}' for text in problems]


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--usda-root', required=True)
    parser.add_argument('--c0', required=True)
    parser.add_argument('--decisions', required=True)
    parser.add_argument('--out', required=True)
    parser.add_argument('--retrieved-on', required=True)
    args = parser.parse_args()
    retrieved_on = args.retrieved_on

    catalog = {item['key']: item for item in json.load(open(args.c0, encoding='utf-8'))['ingredients']}
    decisions = json.load(open(args.decisions, encoding='utf-8'))
    if set(catalog) != set(decisions):
        sys.exit(f'decisions and catalog differ: {sorted(set(catalog) ^ set(decisions))}')
    derivations, units = load_derivations(args.usda_root)
    wanted = {tag: {d['fdcId'] for d in decisions.values() if d.get('source') == tag} for tag in DATASETS}
    data = {tag: load_dataset(args.usda_root, tag, wanted[tag]) for tag in DATASETS}

    records, unresolved, problems = [], [], []
    for key in sorted(decisions):
        decision, c0 = decisions[key], catalog[key]
        if decision['decision'] == 'UNRESOLVED':
            unresolved.append({'c0Key': key, 'name': c0['name'], 'reason': decision['reason'], 'uses': c0['uses']})
            continue
        tag, fdc = decision['source'], decision['fdcId']
        foods, nutrients, portions = data[tag]
        food = foods.get(fdc)
        if food is None:
            problems.append(f'{key}: fdc id {fdc} is not in the {tag} dataset')
            continue
        rows = nutrients[fdc]
        energy, atwater_label = energy_record(rows, derivations)
        values = {'energyKcal': energy}
        for nutrient_id, name in NUTRIENT_IDS.items():
            if name == 'energyKcal':
                continue
            values[name] = nutrient_record(rows[nutrient_id], derivations) if nutrient_id in rows else {'amount': None, 'derivation': None, 'samples': None}
        if values['energyKcal']['amount'] is None:
            problems.append(f'{key}: no energy value in USDA data')
        problems.extend(check_ranges(key, values))
        unit_weights = portion_units(portions[fdc], units)
        density = None
        if key in LIQUID_KEYS:
            cup = [u for u in unit_weights if u['amount'] == 1.0 and CUP_LABEL.match(u['unit'])]
            if cup:
                density = round(cup[0]['gramsPerUnit'] / CUP_ML, 3)
        name = c0['name']
        source = {
            'kind': 'USDA_FDC',
            'fdcId': fdc,
            'dataType': food['data_type'],
            'release': DATASETS[tag]['release'],
            'description': food['description'],
            'retrievedAt': retrieved_on,
            'retrievedFrom': f'https://fdc.nal.usda.gov/food-details/{fdc}/nutrients',
            'dataset': DATASETS[tag]['zip'],
        }
        records.append({
            'key': 'food:' + key.replace('_', '-'),
            'revision': 1,
            'status': 'DRAFT',
            'c0Key': key,
            'composition': c0['composition'],
            'safetyClass': SAFETY_CLASS_BY_KEY.get(key),
            'excludesVegetarian': key in EXCLUDES_VEGETARIAN,
            'excludesVegan': key in EXCLUDES_VEGAN,
            'name': {'en': name},
            'form': decision['form'],
            'foodGroup': c0['category'],
            'nutrients': values,
            'source': source,
            'selectionNote': decision.get('note') if decision['decision'] == 'INCLUDED' else None,
            'estimate': None if decision['decision'] == 'INCLUDED' else {'method': 'SIMILAR_PRODUCT', 'reason': decision['reason'], 'basisFdcId': fdc, 'basisDescription': food['description']},
            'energyNote': atwater_label,
            'allergenMetadata': allergen_metadata(c0, decision['form']),
            'gluten': {'status': 'NOT_ASSESSED', 'sources': []},
            'densityGPerMl': density,
            'unitWeights': [{'unit': u['unit'], 'gramsPerUnit': u['gramsPerUnit'], 'source': f'USDA FoodData Central food_portion, fdc_id {fdc}'} for u in unit_weights],
        })
    if problems:
        sys.exit('problems:\n' + '\n'.join(problems))

    os.makedirs(args.out, exist_ok=True)
    json.dump(records, open(os.path.join(args.out, 'foods.json'), 'w', encoding='utf-8'), indent=2, ensure_ascii=False)
    json.dump(unresolved, open(os.path.join(args.out, 'unresolved.json'), 'w', encoding='utf-8'), indent=2, ensure_ascii=False)
    sources = []
    for tag, info in DATASETS.items():
        zip_path = os.path.join(args.usda_root, info['zip'])
        sources.append({'name': info['zip'], 'bytes': os.path.getsize(zip_path), 'sha256': sha256_of(zip_path), 'release': info['release'], 'license': 'CC0 1.0', 'page': 'https://fdc.nal.usda.gov/download-datasets', 'retrievedOn': retrieved_on})
    json.dump(sources, open(os.path.join(args.out, 'sources.json'), 'w', encoding='utf-8'), indent=2, ensure_ascii=False)
    lacking = sorted(r['c0Key'] for r in records if r['c0Key'] in LIQUID_KEYS and r['densityGPerMl'] is None)
    print('liquids without density (ml to grams stays refused):', ', '.join(lacking) or 'none')
    print(f'foods {len(records)}, estimates {sum(1 for r in records if r["estimate"])}, unresolved {len(unresolved)}, unit weights {sum(len(r["unitWeights"]) for r in records)}')


main()
