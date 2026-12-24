import argparse
import csv
import hashlib
import json
import os
import re
import sys

SCHEMA_VERSION = 1
APPROVED_IMAGE = 'APPROVED_IMAGE'
OBJECT_KEY_FORMAT = 'catalog/v1/techniques/{key}/{sha256}-{width}.webp'
NO_MATCH = sys.maxsize


def read_csv(path):
    with open(path, encoding='utf-8-sig') as file:
        return list(csv.DictReader(file))


def sha256_of(data):
    return hashlib.sha256(data).hexdigest()


def load_recipes(directory):
    recipes = {}
    for name in sorted(os.listdir(directory)):
        if not name.endswith('.json'):
            continue
        with open(os.path.join(directory, name), encoding='utf-8') as file:
            recipe = json.load(file)
        recipes[recipe['slug']] = recipe
    return recipes


def load_techniques(archive):
    with open(os.path.join(archive, 'image-catalog-approved.json'), encoding='utf-8') as file:
        assets = json.load(file)['assets']
    techniques = {}
    for asset in assets:
        if asset['image_status'] != APPROVED_IMAGE:
            sys.exit(f"{asset['technique_key']} is not an approved image")
        with open(os.path.join(archive, asset['file']), 'rb') as file:
            data = file.read()
        if sha256_of(data) != asset['sha256'] or len(data) != asset['bytes']:
            sys.exit(f"{asset['file']} does not match its checksum or size")
        expected_key = OBJECT_KEY_FORMAT.format(key=asset['technique_key'], sha256=asset['sha256'], width=asset['width'])
        if asset['suggested_object_key'] != expected_key:
            sys.exit(f"{asset['technique_key']} has an unexpected object key")
        techniques[asset['technique_key']] = {
            'key': asset['technique_key'],
            'sha256': asset['sha256'],
            'width': asset['width'],
            'height': asset['height'],
            'byteSize': asset['bytes'],
            'pattern': re.compile(asset['regex'], re.IGNORECASE),
        }
    return techniques


def step_of(recipes, candidate):
    recipe = recipes.get(candidate['recipe_slug'])
    if recipe is None or str(recipe['version']) != candidate['recipe_version']:
        return None
    step = next((step for step in recipe['steps'] if step['id'] == candidate['step_id']), None)
    if step is None or sha256_of(step['text']['en'].encode('utf-8')) != candidate['step_text_sha256']:
        return None
    return step


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--archive', required=True)
    parser.add_argument('--review', required=True)
    parser.add_argument('--recipes', required=True)
    parser.add_argument('--out', required=True)
    arguments = parser.parse_args()

    recipes = load_recipes(arguments.recipes)
    techniques = load_techniques(arguments.archive)
    with open(arguments.review, encoding='utf-8') as file:
        review = json.load(file)
    rejected = {(entry['recipe'], entry['step'], entry['technique']) for entry in review['rejected']}
    if len(rejected) != len(review['rejected']):
        sys.exit('The review lists a candidate twice')

    candidates_path = os.path.join(arguments.archive, 'candidate-mappings.csv')
    with open(candidates_path, 'rb') as file:
        if sha256_of(file.read()) != review['candidatesSha256']:
            sys.exit('The candidates differ from the reviewed ones; review the new candidates first')
    candidates = read_csv(candidates_path)
    seen = set()
    stale = 0
    choices = {}
    for order, candidate in enumerate(candidates):
        identity = (candidate['recipe_slug'], candidate['step_id'], candidate['technique_key'])
        seen.add(identity)
        step = step_of(recipes, candidate)
        if step is None:
            stale += 1
            continue
        if identity in rejected:
            continue
        technique = techniques[candidate['technique_key']]
        match = technique['pattern'].search(step['text']['en'])
        rank = (match.start() if match else NO_MATCH, order)
        place = (candidate['recipe_slug'], step['id'])
        current = choices.get(place)
        if current is None or rank < current['rank']:
            choices[place] = {
                'rank': rank,
                'binding': {
                    'recipe': candidate['recipe_slug'],
                    'version': int(candidate['recipe_version']),
                    'step': step['id'],
                    'textSha256': candidate['step_text_sha256'],
                    'technique': technique['key'],
                },
                'n': step['n'],
            }

    unknown = rejected - seen
    if unknown:
        sys.exit(f'The review names {len(unknown)} candidates that the archive does not have')

    steps = [choice['binding'] for choice in sorted(choices.values(), key=lambda choice: (choice['binding']['recipe'], choice['n']))]
    manifest = {
        'schemaVersion': SCHEMA_VERSION,
        'techniques': [
            {name: technique[name] for name in ('key', 'sha256', 'width', 'height', 'byteSize')}
            for technique in sorted(techniques.values(), key=lambda technique: technique['key'])
        ],
        'steps': steps,
    }
    with open(arguments.out, 'w', encoding='utf-8') as file:
        file.write(json.dumps(manifest, indent=2, ensure_ascii=False) + '\n')

    recipes_with_photo = len({binding['recipe'] for binding in steps})
    print(f'candidates {len(candidates)}, stale {stale}, rejected {len(rejected)}')
    print(f'steps with a photo {len(steps)}, recipes with a photo {recipes_with_photo} of {len(recipes)}')
    print(f'techniques {len(techniques)}, used {len({binding["technique"] for binding in steps})}')


if __name__ == '__main__':
    main()
