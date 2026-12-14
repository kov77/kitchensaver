# -*- coding: utf-8 -*-
import json
import os
import re
import sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..')) + '/'
C0 = json.load(open(ROOT + 'docs/data/c0-catalog.json', encoding='utf-8'))
BY_SLUG = {recipe['slug']: recipe for recipe in C0['recipes']}
FOODS = {food['key']: food for food in json.load(open(ROOT + 'data/foods/foods.json', encoding='utf-8'))}
SAFETY_SOURCE = {
    'name': 'USDA FSIS, Safe Minimum Internal Temperature Chart (page updated 2025-04-14)',
    'url': 'https://www.fsis.usda.gov/food-safety/safe-food-handling-and-preparation/food-safety-basics/safe-temperature-chart',
    'retrievedOn': '2026-11-28',
}
LEFTOVER_SOURCE = {
    'name': 'FoodSafety.gov, Cold Food Storage Chart (date last reviewed 2023-09-19)',
    'url': 'https://www.foodsafety.gov/food-safety-charts/cold-food-storage-charts',
    'retrievedOn': '2026-11-29',
}
SAFETY_BY_CLASS = {
    'POULTRY': (165, 0),
    'GROUND_POULTRY': (165, 0),
    'GROUND_MEAT': (160, 0),
    'WHOLE_CUT_RED_MEAT': (145, 3),
    'FISH_SEAFOOD': (145, 0),
    'EGGS': (160, 0),
}
RICE_YIELD_BASIS = 'Raw energy per 100 g divided by cooked energy per 100 g of the same rice (FDC 168877 and 168878): water uptake changes mass, not energy'
MEALS = {'Breakfast': 'BREAKFAST', 'Lunch': 'LUNCH', 'Dinner': 'DINNER', 'Snack': 'SNACK'}
ROLES = {'M': 'MAIN', 'S': 'SIDE', 'C': 'SAUCE', 'E': 'SEASONING', 'F': 'FAT', 'G': 'GARNISH'}
SERVING_RANGES = {1: (1, 4), 2: (1, 6), 4: (2, 8), 6: (2, 10)}


def kebab(text):
    return re.sub(r'[^a-z0-9]+', '-', text.lower()).strip('-')


def parse(path):
    recipes = []
    current = None
    for raw_line in open(path, encoding='utf-8'):
        line = raw_line.rstrip('\n')
        if not line.strip() or line.startswith('#'):
            continue
        if line.startswith('@'):
            if current:
                recipes.append(current)
            slug, title, summary, base, leftovers, burner, family, components = [part.strip() for part in line[1:].split('|')]
            current = {'slug': slug, 'title': title, 'summary': summary, 'base': int(base), 'leftovers': leftovers, 'burner': int(burner), 'family': family, 'components': [] if components == '-' else components.split(','), 'ingredients': [], 'steps': []}
        elif line.startswith('m '):
            parts = [part.strip() for part in line[2:].split('|')]
            if current is None or len(parts) != 7 or parts[0] not in MEALS or parts[6] not in ('y', 'n') or not parts[2].isdigit():
                raise SystemExit('bad line: ' + line)
            meal, cuisine, difficulty, technique, structure, flavor, family_friendly = parts
            current['meta'] = {'meal': meal, 'cuisine': cuisine, 'diff': int(difficulty), 'technique': technique, 'structure': structure, 'flavor': flavor, 'family': family_friendly == 'y'}
        elif line.startswith('i '):
            tokens = line[2:].split()
            optional = tokens[0].startswith('?')
            key = tokens[0].lstrip('?')
            grams = float(tokens[1]) if '.' in tokens[1] else int(tokens[1])
            entry = {'key': key, 'id': key, 'grams': grams, 'role': ROLES[tokens[2]], 'required': not optional, 'component': None, 'display': None}
            for token in tokens[3:]:
                if token.startswith('c:'):
                    entry['component'] = token[2:]
                elif token.startswith('d:'):
                    amount, unit = token[2:].split(':', 1)
                    entry['display'] = (float(amount) if '.' in amount else int(amount), unit.replace('_', ' '))
                elif token.startswith('id:'):
                    entry['id'] = token[3:]
            current['ingredients'].append(entry)
        elif line.startswith('s '):
            phase, attended, minutes, after, uses, ingredients, text = [part.strip() for part in line[2:].split('|')]
            current['steps'].append({'phase': phase, 'attended': attended == 'a', 'minutes': int(minutes), 'after': [] if after == '-' else [int(x) for x in after.split(',')], 'uses': [] if uses == '-' else uses.split(','), 'ingredients': [] if ingredients == '-' else ingredients.split(','), 'text': text})
        else:
            raise SystemExit('bad line: ' + line)
    if current:
        recipes.append(current)
    return recipes


def build(recipe):
    c0 = recipe.get('meta') or BY_SLUG[recipe['slug']]
    ingredients = []
    safety = []
    vegetarian = True
    vegan = True
    for entry in recipe['ingredients']:
        food = FOODS['food:' + entry['key']]
        vegetarian = vegetarian and not food['excludesVegetarian']
        vegan = vegan and not food['excludesVegan']
        item = {'id': entry['id'], 'food': {'key': food['key'], 'revision': 1}, 'grams': entry['grams'], 'form': food['form'], 'role': entry['role'], 'required': entry['required']}
        if entry['component']:
            item['component'] = entry['component']
        if entry['display']:
            item['display'] = {'amount': entry['display'][0], 'unit': entry['display'][1]}
        if entry['key'] == 'rice-white-raw' and food['form'] == 'RAW':
            item['yieldFactor'] = 2.808
            item['yieldBasis'] = RICE_YIELD_BASIS
        ingredients.append(item)
        if food['form'] == 'RAW' and food['safetyClass']:
            temperature, rest = SAFETY_BY_CLASS[food['safetyClass']]
            safety.append({'ingredientId': entry['id'], 'productClass': food['safetyClass'], 'minInternalTempF': temperature, 'restMinutes': rest, 'source': SAFETY_SOURCE})
    steps = []
    for number, step in enumerate(recipe['steps'], 1):
        steps.append({'id': f's{number}', 'n': number, 'phase': step['phase'], 'attended': step['attended'], 'durationMinutes': step['minutes'], 'after': [f's{x}' for x in step['after']], 'uses': step['uses'], 'ingredients': step['ingredients'], 'text': {'en': step['text']}})
    leftovers = None
    if recipe['leftovers'] != '-':
        category, fridge, freezer = recipe['leftovers'].split(':')
        leftovers = {'schemaVersion': 1, 'category': category, 'fridgeDays': int(fridge), 'freezerMonths': None if freezer == 'x' else int(freezer), 'reheatMinInternalTempF': 165, 'source': LEFTOVER_SOURCE}
    base = recipe['base']
    minimum, maximum = SERVING_RANGES[base]
    return {
        'slug': recipe['slug'], 'kind': 'DISH', 'version': 1, 'status': 'DRAFT',
        'title': {'en': recipe['title']}, 'summary': {'en': recipe['summary']},
        'mealType': MEALS[c0['meal']], 'cuisine': c0['cuisine'], 'difficulty': c0['diff'],
        'servings': {'base': base, 'min': minimum, 'max': maximum},
        'portioningMode': 'COMPONENT_BASED' if recipe['components'] else 'WHOLE_DISH',
        'mealPrep': leftovers is not None, 'familyFriendly': bool(c0['family']),
        'isVegetarian': vegetarian, 'isVegan': vegan,
        'classification': {'schemaVersion': 1, 'technique': c0['technique'].upper().replace(' ', '_'), 'structure': c0['structure'].upper().replace(' ', '_'), 'flavorBase': kebab(c0['flavor']), 'culinaryFamily': recipe['family']},
        'leftovers': leftovers,
        'origin': 'Original text written for KitchenSaver as a draft; not yet cooked',
        'resources': {'burner': max(1, recipe['burner'])},
        'components': [{'key': key} for key in recipe['components']],
        'ingredients': ingredients, 'swaps': [], 'steps': steps, 'safety': safety,
    }


def main():
    written = 0
    for path in sys.argv[1:]:
        for recipe in parse(path):
            record = build(recipe)
            target = ROOT + 'data/recipes/' + record['slug'] + '.json'
            with open(target, 'w', encoding='utf-8') as handle:
                json.dump(record, handle, indent=2, ensure_ascii=False)
                handle.write('\n')
            written += 1
    print('written', written)


if __name__ == '__main__':
    main()
