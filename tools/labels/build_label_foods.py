# -*- coding: utf-8 -*-
import argparse
import json
import statistics
import sys

MAX_ENERGY_DIFFERENCE = 0.25
MIN_PRODUCTS = 3
ATWATER = (4, 9, 4)

INCLUDE = {
    'paneer': ['0797677706303', '0208767001920', '0856904000017', '8906023642048', '0797677718306', '5035251004823', '8716944000007', '8906060691177', '5038961001359'],
    'gochujang': ['0846034006393', '8809410721459', '8801052435015', '8801005171472'],
    'doubanjiang': ['6909003888612', '6923807807075', '0078895731033', '0783054221231'],
    'curry_paste_green': ['0084909002365', '8853662057675', '8853662041414', '0084909005465', '9310432180692', '5400113013075'],
    'curry_roux': ['4901002075415', '0074880030716', '0077377113152', '0077377677968', '0077377860339'],
    'garam_masala': ['7340191156425', '8902167000126', '3166296650057'],
    'ramen': ['0667888101917', '0059491000204', '8934566002517', '0667888102167', '0627735021249', '0645175571636', '0628915787740', '8901014003181'],
    'gnocchi': ['0078411102019', '0779921228915', '0029737513188', '20830991', '26344102'],
    'nori': ['0669556020032', '5060194790052', '6927028302074', '9310432400103', '8435081103067'],
    'jerk_seasoning': ['5012389672490', '5012389670083', '7032069100370', '0072736032013'],
    'taco_seasoning': ['0041220796090', '0070038641513', '5060230051857'],
}

EXCLUDED_BECAUSE = {
    '0856904000352': 'low-fat paneer, a different product',
    '0810049183028': 'bean paste in chili oil, an oil-based product',
    '6921804700849': 'bean paste in chili oil, an oil-based product',
    '6921804700108': 'chili crisp with beans, an oil-based product',
    '6909003888018': 'Pixian paste with chili oil, an oil-based product',
    '8801045290324': 'ready curry sauce, not a roux block',
    '8850030190613': 'energy in kJ entered as kcal',
    '4056489367130': 'under 80 kcal, probably a diluted or sauce-type product',
    '8855237000895': 'under 80 kcal, probably a diluted or sauce-type product',
    '20015886': 'under 80 kcal, probably a diluted or sauce-type product',
    '6934731200122': 'cooked or ready noodle soup, not a dry block',
    '6971239740026': 'plain dried noodles, not a fried instant block',
    '8906046141085': 'values repeat the 1 to 6 ratio of a per-serving label, not per 100 g',
    '4088600415857': 'energy differs from the macros by more than 25 percent',
    '3166296650057': None,
    '03106424': 'values look like a per-serving label, not per 100 g',
    '8901774002387': 'values look like a per-serving label, not per 100 g',
    '0078411102019': None,
    '5060194790052': None,
    '0070038641513': None,
    '0052100302690': 'same values as another product already used',
    '0671635704146': 'same values as another product already used',
}

ZERO_AS_UNKNOWN = {'gochujang', 'doubanjiang', 'taco_seasoning', 'jerk_seasoning', 'curry_paste_green'}

LOW_CONFIDENCE = {
    'jerk_seasoning': 'LOW CONFIDENCE: the products range from 60 to 209 kcal per 100 g because marinades, sauces and oil-based pastes are mixed',
    'taco_seasoning': 'LOW CONFIDENCE: only three products, their labels are rounded per serving of a few grams',
    'garam_masala': 'MEDIUM CONFIDENCE: only three products',
    'curry_paste_green': 'MEDIUM CONFIDENCE: coconut-based pastes range from 108 to 318 kcal per 100 g',
    'gnocchi': 'MEDIUM CONFIDENCE: the products fall into two groups of about 130 to 165 and 230 kcal per 100 g',
    'nori': 'MEDIUM CONFIDENCE: carbohydrates range from 14 to 46 g per 100 g',
    'doubanjiang': 'MEDIUM CONFIDENCE: only four products and some labels round fat to zero',
}

SAGE_TABLE = {
    'name': 'UK food composition table (McCance and Widdowson, CoFID), sage, fresh',
    'references': [
        'https://patient.info/nutrition/foods/sage-fresh',
        'https://www.fitatu.com/catalog/en/sage-fresh--195884',
        'https://www.calorieking.com/gb/en/foods/f/calories-in-herbs-spices-sage-fresh/2DWiKhBZS2OdIc5QUfzp7Q',
    ],
    'kcal': 119, 'protein': 3.9, 'fat': 4.6, 'carbs': 15.6,
}

FOODS = {
    'paneer': {'name': 'Paneer', 'form': 'READY', 'group': 'dairy', 'vegetarian_excluded': False, 'vegan_excluded': True, 'note': 'Fresh paneer cheese, label values per 100 g'},
    'sage': {'name': 'Fresh sage', 'form': 'RAW', 'group': 'herb', 'vegetarian_excluded': False, 'vegan_excluded': False, 'note': 'Fresh sage leaves'},
    'gnocchi': {'name': 'Potato gnocchi, packaged', 'form': 'RAW', 'group': 'pasta', 'vegetarian_excluded': False, 'vegan_excluded': False, 'note': 'Packaged potato gnocchi as sold, before cooking'},
    'ramen': {'name': 'Ramen noodles, dry (instant noodle block)', 'form': 'DRIED', 'group': 'pasta', 'vegetarian_excluded': False, 'vegan_excluded': False, 'note': 'Fried instant ramen noodle blocks; the labels include the seasoning sachet where the package has one, so salt is higher than for plain noodles'},
    'turkey_deli': {'name': 'Turkey breast, deli sliced', 'form': 'READY', 'group': 'processed', 'vegetarian_excluded': True, 'vegan_excluded': True, 'note': 'Sliced cooked turkey breast, label values per 100 g'},
    'gochujang': {'name': 'Gochujang', 'form': 'READY', 'group': 'sauce', 'vegetarian_excluded': False, 'vegan_excluded': False, 'note': 'Korean fermented red pepper paste'},
    'doubanjiang': {'name': 'Doubanjiang (chili bean paste)', 'form': 'READY', 'group': 'sauce', 'vegetarian_excluded': False, 'vegan_excluded': False, 'note': 'Chili broad bean paste; the oil-based pastes are excluded'},
    'curry_roux': {'name': 'Japanese curry roux block', 'form': 'READY', 'group': 'sauce', 'vegetarian_excluded': True, 'vegan_excluded': True, 'note': 'Japanese curry roux blocks; some contain beef fat or milk solids, so the food is treated as animal-derived for diets'},
    'curry_paste_green': {'name': 'Thai green curry paste', 'form': 'READY', 'group': 'sauce', 'vegetarian_excluded': True, 'vegan_excluded': True, 'note': 'Thai green curry paste; shrimp paste is typical, so it is treated as animal-derived'},
    'garam_masala': {'name': 'Garam masala', 'form': 'DRIED', 'group': 'spice', 'vegetarian_excluded': False, 'vegan_excluded': False, 'note': 'Garam masala spice blend'},
    'jerk_seasoning': {'name': 'Jerk seasoning', 'form': 'READY', 'group': 'spice', 'vegetarian_excluded': False, 'vegan_excluded': False, 'note': 'Jamaican jerk seasoning as a wet paste'},
    'taco_seasoning': {'name': 'Taco seasoning', 'form': 'DRIED', 'group': 'spice', 'vegetarian_excluded': False, 'vegan_excluded': False, 'note': 'Dry taco seasoning mix'},
    'nori': {'name': 'Nori sheets', 'form': 'DRIED', 'group': 'veg', 'vegetarian_excluded': False, 'vegan_excluded': False, 'note': 'Dried or roasted nori sheets'},
}


def energy_kcal(row):
    if row.get('kcal') is not None:
        return float(row['kcal'])
    if row.get('kj') is not None:
        return float(row['kj']) / 4.184
    return None


def rejection(row):
    if 'error' in row:
        return 'no data: ' + row['error']
    if row.get('per') != '100g':
        return 'values are not per 100 g'
    kcal = energy_kcal(row)
    protein, fat, carbs = row.get('protein'), row.get('fat'), row.get('carbs')
    if kcal is None or protein is None or fat is None or carbs is None:
        return 'a value is missing'
    if min(kcal, protein, fat, carbs) < 0 or kcal > 900:
        return 'a value is out of range'
    if protein + fat + carbs > 101 or max(protein, fat, carbs) > 100:
        return 'macros above 100 g'
    if protein == 0 and fat == 0:
        return 'protein and fat are both zero (rounded label)'
    macro = ATWATER[0] * protein + ATWATER[1] * fat + ATWATER[2] * carbs
    if macro <= 0 or abs(macro - kcal) / max(macro, kcal) > MAX_ENERGY_DIFFERENCE:
        return 'energy differs from the macros by more than 25 percent'
    return None


def median_value(values, zero_as_unknown=False):
    if zero_as_unknown:
        positive = [value for value in values if value > 0]
        if len(positive) >= 2:
            values = positive
    return round(statistics.median(values), 2)


def sage_record(item, retrieved_on):
    decision = FOODS['sage']
    derivation = 'UK food composition table value for fresh sage, also listed by three public nutrition sites that republish it'
    return {
        'key': 'food:sage', 'revision': 1, 'status': 'DRAFT', 'c0Key': 'sage', 'composition': item['composition'],
        'safetyClass': None, 'excludesVegetarian': False, 'excludesVegan': False,
        'name': {'en': decision['name']}, 'form': decision['form'], 'foodGroup': decision['group'],
        'nutrients': {
            'energyKcal': {'amount': SAGE_TABLE['kcal'], 'derivation': derivation, 'samples': None},
            'proteinG': {'amount': SAGE_TABLE['protein'], 'derivation': derivation, 'samples': None},
            'fatG': {'amount': SAGE_TABLE['fat'], 'derivation': derivation, 'samples': None},
            'carbsG': {'amount': SAGE_TABLE['carbs'], 'derivation': derivation, 'samples': None},
        },
        'source': {
            'kind': 'DERIVED', 'method': 'FOOD_TABLE',
            'description': SAGE_TABLE['name'] + '. One underlying table, not independent measurements.',
            'retrievedAt': retrieved_on, 'retrievedFrom': SAGE_TABLE['references'][0], 'dataset': 'McCance and Widdowson composition of foods (CoFID), as republished',
            'references': SAGE_TABLE['references'],
        },
        'selectionNote': decision['note'], 'estimate': None, 'energyNote': None,
        'allergenMetadata': {'status': 'KNOWN', 'evidence': 'INHERENT', 'allergens': [], 'mayContain': [], 'otherAllergenLabels': []},
        'gluten': {'status': 'NOT_ASSESSED', 'sources': []},
        'densityGPerMl': None, 'unitWeights': [],
    }


def build(raw, c0, retrieved_on):
    ingredients = {item['key']: item for item in c0['ingredients']}
    records = []
    audit = []
    for key, rows in raw.items():
        decision = FOODS[key]
        chosen = INCLUDE.get(key)
        seen = set()
        used = []
        entries = []
        for row in rows:
            reason = rejection(row)
            if reason is None and chosen is not None and row['code'] not in chosen:
                reason = EXCLUDED_BECAUSE.get(row['code']) or 'not a match for the food definition'
            if reason is None:
                signature = (energy_kcal(row), row['protein'], row['fat'], row['carbs'])
                if signature in seen:
                    reason = 'identical values to a product already used'
                seen.add(signature)
            entries.append({'barcode': row['code'], 'brand': row.get('brands'), 'countries': [c.replace('en:', '') for c in (row.get('countries') or [])], 'excluded': reason})
            if reason is None:
                used.append(row)
        audit.append({'food': key, 'products': entries, 'used': len(used)})
        if len(used) < MIN_PRODUCTS:
            print(f'SKIP {key}: only {len(used)} usable products', file=sys.stderr)
            continue
        kcals = [energy_kcal(row) for row in used]
        countries = sorted({c.replace('en:', '') for row in used for c in (row.get('countries') or [])})
        item = ingredients[key]
        derivation = f'Median of {len(used)} product labels per 100 g (Open Food Facts, countries: {", ".join(countries)})'
        known = item['composition'] == 'W'
        if known:
            allergen = {'status': 'KNOWN', 'evidence': 'INHERENT', 'allergens': item['allergens'], 'mayContain': [], 'otherAllergenLabels': []}
            if item['allergens']:
                allergen['evidence'] = 'FORMULATION'
        else:
            allergen = {'status': 'UNKNOWN', 'reason': 'BRAND_DEPENDENT', 'possibleAllergens': [{'code': code, 'basis': 'TYPICAL_FORMULATION'} for code in item['allergens']]}
        records.append({
            'key': 'food:' + key.replace('_', '-'), 'revision': 1, 'status': 'DRAFT', 'c0Key': key, 'composition': item['composition'],
            'safetyClass': None, 'excludesVegetarian': decision['vegetarian_excluded'], 'excludesVegan': decision['vegan_excluded'],
            'name': {'en': decision['name']}, 'form': decision['form'], 'foodGroup': decision['group'],
            'nutrients': {
                'energyKcal': {'amount': median_value(kcals), 'derivation': derivation, 'samples': len(used)},
                'proteinG': {'amount': median_value([row['protein'] for row in used], key in ZERO_AS_UNKNOWN), 'derivation': derivation, 'samples': len(used)},
                'fatG': {'amount': median_value([row['fat'] for row in used], key in ZERO_AS_UNKNOWN), 'derivation': derivation, 'samples': len(used)},
                'carbsG': {'amount': median_value([row['carbs'] for row in used], key in ZERO_AS_UNKNOWN), 'derivation': derivation, 'samples': len(used)},
            },
            'source': {
                'kind': 'DERIVED', 'method': 'LABEL_MEDIAN',
                'description': f'Median of {len(used)} product labels from Open Food Facts (ODbL), countries: {", ".join(countries)}.',
                'retrievedAt': retrieved_on, 'retrievedFrom': 'https://world.openfoodfacts.org/', 'dataset': 'Open Food Facts product labels',
                'products': [{'reference': row['code'], 'brand': row.get('brands') or None, 'countries': [c.replace('en:', '') for c in (row.get('countries') or ['unknown'])]} for row in used],
            },
            'selectionNote': decision['note'] + ('. ' + LOW_CONFIDENCE[key] if key in LOW_CONFIDENCE else ''), 'estimate': None, 'energyNote': None,
            'allergenMetadata': allergen, 'gluten': {'status': 'NOT_ASSESSED', 'sources': []},
            'densityGPerMl': None, 'unitWeights': [],
        })
    records.append(sage_record(ingredients['sage'], retrieved_on))
    return records, audit


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--raw', required=True)
    parser.add_argument('--c0', required=True)
    parser.add_argument('--foods', required=True)
    parser.add_argument('--audit', required=True)
    parser.add_argument('--retrieved-on', required=True)
    args = parser.parse_args()
    raw = json.load(open(args.raw, encoding='utf-8'))
    c0 = json.load(open(args.c0, encoding='utf-8'))
    records, audit = build(raw, c0, args.retrieved_on)
    foods = json.load(open(args.foods, encoding='utf-8'))
    label_keys = {record['key'] for record in records}
    merged = [food for food in foods if food['key'] not in label_keys] + records
    merged.sort(key=lambda food: food['key'])
    with open(args.foods, 'w', encoding='utf-8') as handle:
        json.dump(merged, handle, ensure_ascii=False, indent=2)
        handle.write('\n')
    with open(args.audit, 'w', encoding='utf-8') as handle:
        json.dump({'retrievedOn': args.retrieved_on, 'rules': {'perBasis': '100g', 'maxEnergyDifference': MAX_ENERGY_DIFFERENCE, 'minProducts': MIN_PRODUCTS}, 'foods': audit}, handle, ensure_ascii=False, indent=2)
        handle.write('\n')
    print(f'merged {len(records)} label foods')


if __name__ == '__main__':
    main()
