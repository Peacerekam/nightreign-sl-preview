/*
 * Takes names, icons and maps from your own copy of the game:
 *   npm run extract-assets -- "D:\SteamLibrary\steamapps\common\ELDEN RING NIGHTREIGN\Game"
 *
 * Names go to save-reader/src/gameNames.json, which is committed.
 * Pictures go to client/public/game, which is not: they are FromSoftware's artwork.
 */
import { createDecipheriv } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { openGame } from './archive.js';
import { decodeRegion } from './bc7.js';
import { createDecompressor, listBinder, readText, readTextures } from './formats.js';

const PICTURES = fileURLToPath(new URL('../../client/public/game/', import.meta.url));
const NAMES = fileURLToPath(new URL('../../save-reader/src/gameNames.json', import.meta.url));
const REGULATION_KEY = Buffer.from('9A8EE90C4C01A43168A17D9D75E4A7D02107EBCF43D5ACB0554F941601B57918', 'hex');

/** Nightfarer IDs 1-10 and Nightlord IDs 0-9, as used in the save. */
const HERO_IDS = Array.from({ length: 10 }, (_, i) => i + 1);
const NIGHTLORD_ICONS = [41800, 41801, 41802, 41803, 41804, 41805, 41806, 41807, 41810, 41811];
const EVERDARK_ICONS = { 0: 41830, 1: 41831, 2: 41832, 3: 41833, 4: 41834, 5: 41835, 6: 41836, 8: 41838 };
/** Limveld, Mountaintop, Crater, Rotted Woods, Great Hollow, Noklateo. */
const MAP_IDS = [0, 1, 2, 3, 4, 5];
const [TILE_SIZE, TILES_PER_SIDE] = [256, 6];

const gameFolder = process.argv[2];
if (!gameFolder || !existsSync(join(gameFolder, 'nightreign.exe'))) {
  console.error('Usage: npm run extract-assets -- "<folder that contains nightreign.exe>"');
  process.exit(1);
}
const game = openGame(gameFolder);
const decompress = createDecompressor(gameFolder);

const names = await readNames();
await writeFile(NAMES, formatNames(names));
console.log(`Names: ${Object.entries(names).map(([kind, rows]) => `${Object.keys(rows).length} ${kind}`).join(', ')}`);

await rm(PICTURES, { recursive: true, force: true });
await saveIcons(readAtlases());
await saveMaps();
game.close();
console.log(`Pictures saved to ${PICTURES}`);

// --- Names -----------------------------------------------------------------

async function readNames() {
  const text = readTextFiles();
  const params = await readParams();
  const find = (files, id) => files.map((file) => text.get(file)?.get(id)).find(Boolean);

  const weapons = {};
  for (const [id, row] of params.rows('EquipParamWeapon')) {
    const name = find(['WeaponName', 'WeaponName_dlc01'], id);
    // Rarity: 0 common, 1 uncommon, 2 rare, 3 legendary.
    if (name) weapons[id] = [name, row.readUInt16LE(0xbe), row[0x240]];
  }
  const talismans = {};
  for (const [id, row] of params.rows('EquipParamAccessory')) {
    const name = find(['AccessoryName', 'AccessoryName_dlc01'], id);
    if (name) talismans[id] = [name, row.readInt16LE(0x14)];
  }
  const relics = {};
  for (const [id, row] of params.rows('EquipParamAntique')) {
    const name = find(['AntiqueName', 'AntiqueName_dlc01'], id);
    if (name) relics[id] = [name, row.readUInt16LE(0x1c)];
  }
  // What relics do. Many effects share the text of another one, named by one of three fields.
  const effects = {};
  for (const [id, row] of params.rows('AttachEffectParam')) {
    const texts = [id, ...[0x1c, 0x0c, 0x38].map((field) => row.readInt32LE(field))];
    const line = texts.map((text) => find(['AttachEffectName', 'AttachEffectName_dlc01'], text)).find(Boolean);
    if (line) effects[id] = line.trim().replace(/\s+/g, ' ');
  }
  const enemies = {};
  for (const file of ['NpcName', 'NpcName_dlc01']) {
    for (const [id, name] of text.get(file)) if (name.trim()) enemies[id] = name;
  }
  // The third field is the line shown on the result screen's timeline.
  const events = {};
  for (const [id, row] of params.rows('UserDispLogParam')) {
    const line = find(['CL_MenuText', 'CL_MenuText_dlc01'], row.readInt32LE(8));
    if (line) events[id] = line.trim();
  }
  return { weapons, talismans, relics, effects, enemies, events };
}

function readTextFiles() {
  const files = new Map();
  for (const name of ['item_dlc01', 'menu_dlc01']) {
    const binder = decompress(game.read(`/msg/engus/${name}.msgbnd.dcx`));
    for (const { name: file, offset, size } of listBinder(binder)) {
      files.set(file.replace(/\.fmg$/, ''), readText(binder.subarray(offset, offset + size)));
    }
  }
  return files;
}

/** regulation.bin holds the game's parameter tables. */
async function readParams() {
  const file = await readFile(join(gameFolder, 'regulation.bin'));
  const decipher = createDecipheriv('aes-256-cbc', REGULATION_KEY, file.subarray(0, 16)).setAutoPadding(false);
  const binder = decompress(Buffer.concat([decipher.update(file.subarray(16)), decipher.final()]));
  const entries = new Map(listBinder(binder).map((entry) => [entry.name, entry]));
  return {
    rows(name) {
      const { offset, size } = entries.get(`${name}.param`);
      const param = binder.subarray(offset, offset + size);
      return Array.from({ length: param.readUInt16LE(0x0a) }, (_, i) => {
        const at = 0x40 + i * 24;
        return [param.readInt32LE(at), param.subarray(Number(param.readBigInt64LE(at + 8)))];
      });
    },
  };
}

/** One entry per line, so a game update gives a readable diff. */
function formatNames(kinds) {
  const blocks = Object.entries(kinds).map(([kind, rows]) => {
    const lines = Object.entries(rows).map(([id, value]) => `    "${id}": ${JSON.stringify(value)}`);
    return `  "${kind}": {\n${lines.join(',\n')}\n  }`;
  });
  return `{\n${blocks.join(',\n')}\n}\n`;
}

// --- Pictures --------------------------------------------------------------

/** The menu icons are packed into large sheets, each with a layout file saying what is where. */
function readAtlases() {
  const icons = new Map();
  for (const pack of ['01_common_h', '21_common_dlc01_h']) {
    const sheets = new Map(readTextures(decompress(game.read(`/menu/${pack}.tpf.dcx`))).map(({ name, dds }) => [name, dds]));
    const layouts = decompress(game.read(`/menu/${pack}.sblytbnd.dcx`));
    for (const { name, offset, size } of listBinder(layouts)) {
      const sheet = sheets.get(name.replace(/\.layout$/, ''));
      for (const [, attributes] of layouts.toString('utf8', offset, offset + size).matchAll(/<SubTexture ([^>]+)>/g)) {
        const area = Object.fromEntries([...attributes.matchAll(/(\w+)="([^"]*)"/g)].map(([, key, value]) => [key, value]));
        icons.set(area.name.replace(/\.png$/, ''), {
          sheet,
          area: { x: +area.x, y: +area.y, width: +area.width, height: +area.height },
        });
      }
    }
  }
  return icons;
}

async function saveIcons(icons) {
  async function save(icon, path, size) {
    const found = icons.get(icon);
    if (!found) return false;
    const { data, width, height } = decodeRegion(found.sheet, found.area);
    await savePicture(
      sharp(data, { raw: { width, height, channels: 4 } }).resize(size, size, {
        fit: 'contain',
        background: { r: 0, g: 0, b: 0, alpha: 0 },
      }),
      path,
    );
    return true;
  }

  for (const id of HERO_IDS) {
    await save(`MENU_MenuIcon_${41000 + (id - 1) * 10}`, `nightfarers/${id}.webp`, 192);
    await save(`MENU_MenuIcon_${41120 + id - 1}`, `nightfarers/${id}-crest.webp`, 96);
  }
  for (const [id, icon] of Object.entries(NIGHTLORD_ICONS)) {
    await save(`MENU_MenuIcon_${icon}`, `nightlords/${id}.webp`, 160);
  }
  for (const [id, icon] of Object.entries(EVERDARK_ICONS)) {
    await save(`MENU_MenuIcon_${icon}`, `nightlords/${id}-everdark.webp`, 160);
  }
  for (const kind of ['weapons', 'talismans', 'relics']) {
    const wanted = new Set(Object.values(names[kind]).map(([, icon]) => icon));
    let saved = 0;
    for (const icon of wanted) {
      saved += await save(`MENU_ItemIcon_${String(icon).padStart(5, '0')}`, `${kind}/${icon}.webp`, 96);
    }
    console.log(`Icons for ${kind}: ${saved} of ${wanted.size}`);
  }
  // Map markers are named MENU_MAP_<id>, or MENU_MAP_<icon>_0<id> for the DLC.
  for (const name of icons.keys()) {
    const id = /^MENU_MAP_(?:42\d{3}_)?0*(\d+)(?:_Bonfire)?$/.exec(name)?.[1];
    if (id && Number(id) < 100 && !['50', '51', '52'].includes(id)) await save(name, `markers/${Number(id)}.webp`, 72);
  }
}

async function saveMaps() {
  for (const id of MAP_IDS) {
    const tiles = readTextures(decompress(game.read(`/menu/71_maptile_m0${id}.tpf.dcx`))).flatMap(({ name, dds }) => {
      const position = /_L0_(\d\d)_(\d\d)$/.exec(name);
      if (!position) return []; // Zoomed-out copies and the underground layer.
      const { data, width, height } = decodeRegion(dds);
      const [column, rowFromBottom] = [Number(position[1]), Number(position[2])];
      return {
        input: data,
        raw: { width, height, channels: 4 },
        left: column * TILE_SIZE,
        top: (TILES_PER_SIDE - 1 - rowFromBottom) * TILE_SIZE,
      };
    });
    const size = TILE_SIZE * TILES_PER_SIDE;
    const map = sharp({ create: { width: size, height: size, channels: 3, background: '#000' } }).composite(tiles);
    await savePicture(map, `maps/${id}.webp`);
  }
}

async function savePicture(image, path) {
  const target = join(PICTURES, path);
  await mkdir(join(target, '..'), { recursive: true });
  await image.webp({ quality: 82 }).toFile(target);
}
