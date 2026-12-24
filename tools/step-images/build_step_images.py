import argparse
import hashlib
import json
import os
import struct
import sys

SCHEMA_VERSION = 2
WIDTH = 480
HEIGHT = 360
OBJECT_KEY_FORMAT = 'catalog/v1/techniques/{key}/{sha256}-{width}.webp'
IMAGE_KINDS = ('EXISTING_TECHNIQUE', 'TECHNIQUE', 'RECIPE_STAGE')
RECIPE_DISH = 'RECIPE_DISH'


def sha256_of(data):
    return hashlib.sha256(data).hexdigest()


def read_json(path):
    with open(path, encoding='utf-8') as file:
        return json.load(file)


def checked_json(path, expected_sha256, label):
    with open(path, 'rb') as file:
        data = file.read()
    if sha256_of(data) != expected_sha256:
        sys.exit(f'{label} differs from the reviewed one; review it and update data/step-images/sources.json first')
    return json.loads(data)


def webp_size(data):
    if data[0:4] != b'RIFF' or data[8:12] != b'WEBP':
        return None
    chunk = data[12:16]
    if chunk == b'VP8 ':
        return struct.unpack('<H', data[26:28])[0] & 0x3FFF, struct.unpack('<H', data[28:30])[0] & 0x3FFF
    if chunk == b'VP8X':
        return int.from_bytes(data[24:27], 'little') + 1, int.from_bytes(data[27:30], 'little') + 1
    return None


def image_entry(directory, key, file_name, sha256, byte_size, object_key):
    with open(os.path.join(directory, file_name), 'rb') as file:
        data = file.read()
    if sha256_of(data) != sha256 or len(data) != byte_size:
        sys.exit(f'{file_name} does not match its checksum or size')
    if webp_size(data) != (WIDTH, HEIGHT):
        sys.exit(f'{file_name} is not a {WIDTH}x{HEIGHT} WebP')
    if object_key != OBJECT_KEY_FORMAT.format(key=key, sha256=sha256, width=WIDTH):
        sys.exit(f'{key} has an object key outside the project scheme')
    return {'key': key, 'sha256': sha256, 'width': WIDTH, 'height': HEIGHT, 'byteSize': byte_size}


def load_recipes(directory):
    recipes = {}
    for name in sorted(os.listdir(directory)):
        if name.endswith('.json'):
            recipe = read_json(os.path.join(directory, name))
            recipes[recipe['slug']] = recipe
    return recipes


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--approved', required=True)
    parser.add_argument('--full', required=True)
    parser.add_argument('--recipes', required=True)
    parser.add_argument('--sources', required=True)
    parser.add_argument('--out', required=True)
    arguments = parser.parse_args()

    sources = read_json(arguments.sources)
    approved = checked_json(os.path.join(arguments.approved, 'image-catalog-approved.json'), sources['approvedTechniques']['catalogSha256'], 'The approved technique catalog')
    plan = checked_json(os.path.join(arguments.full, 'step-plan.json'), sources['fullSteps']['stepPlanSha256'], 'The step plan')
    manifest = checked_json(os.path.join(arguments.full, 'manifest.json'), sources['fullSteps']['manifestSha256'], 'The image manifest')

    images = {}
    for asset in approved['assets']:
        images[asset['technique_key']] = image_entry(arguments.approved, asset['technique_key'], asset['file'], asset['sha256'], asset['bytes'], asset['suggested_object_key'])
    for asset in manifest['assets']:
        if asset['image_key'] in images:
            sys.exit(f'{asset["image_key"]} is already an approved image')
        images[asset['image_key']] = image_entry(arguments.full, asset['image_key'], asset['file'], asset['sha256'], asset['bytes'], asset['object_key'])
    if len({image['sha256'] for image in images.values()}) != len(images):
        sys.exit('Two image keys share one file')

    recipes = load_recipes(arguments.recipes)
    bindings = {}
    for step in plan['steps']:
        recipe = recipes.get(step['recipe_slug'])
        place = f'{step["recipe_slug"]}/{step["step_id"]}'
        if recipe is None or recipe['version'] != step['recipe_version']:
            sys.exit(f'{place} belongs to another recipe version')
        recipe_step = next((item for item in recipe['steps'] if item['id'] == step['step_id']), None)
        if recipe_step is None or sha256_of(recipe_step['text']['en'].encode('utf-8')) != step['step_text_sha256']:
            sys.exit(f'{place} has another text than the reviewed one')
        if place in bindings:
            sys.exit(f'{place} is planned twice')
        binding = {'recipe': step['recipe_slug'], 'version': step['recipe_version'], 'step': step['step_id'], 'textSha256': step['step_text_sha256']}
        if step['image_kind'] == RECIPE_DISH:
            binding['kind'] = RECIPE_DISH
        elif step['image_kind'] in IMAGE_KINDS and step['image_key'] in images:
            binding['kind'] = 'IMAGE'
            binding['image'] = step['image_key']
        else:
            sys.exit(f'{place} points to an unknown image {step["image_key"]}')
        bindings[place] = (recipe_step['n'], binding)

    missing = [f'{slug}/{item["id"]}' for slug, recipe in recipes.items() for item in recipe['steps'] if f'{slug}/{item["id"]}' not in bindings]
    if missing:
        sys.exit(f'{len(missing)} recipe steps have no planned picture')

    steps = [binding for _, binding in sorted(bindings.values(), key=lambda item: (item[1]['recipe'], item[0]))]
    output = {'schemaVersion': SCHEMA_VERSION, 'images': sorted(images.values(), key=lambda image: image['key']), 'steps': steps}
    with open(arguments.out, 'w', encoding='utf-8') as file:
        file.write(json.dumps(output, indent=2, ensure_ascii=False) + '\n')

    kinds = {}
    for step in steps:
        kinds[step['kind']] = kinds.get(step['kind'], 0) + 1
    used = {step['image'] for step in steps if step['kind'] == 'IMAGE'}
    print(f'recipes {len(recipes)}, steps {len(steps)}, bindings {kinds}')
    print(f'images {len(images)}, used {len(used)}, stored for later {len(images) - len(used)}')


if __name__ == '__main__':
    main()
