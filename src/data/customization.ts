import type {
  DriverSkinDef,
  DriverSkinId,
  PaintId,
  PaintItemDef,
  PedalSkinDef,
  PedalSkinId,
  PetId,
  PetItemDef,
} from '../core/types';

export const PAINT_LIST: PaintItemDef[] = [
  {
    id: 'classic_red',
    name: 'CLASSIC RED',
    description: 'Factory finish straight out of the Claude Climb garage.',
    paintCost: 0,
    primary: '#e02f26',
    secondary: '#a81e18',
    accent: '#232830',
    stripe: '#f7f7f7',
  },
  {
    id: 'racing_blue',
    name: 'RACING BLUE',
    description: 'Electric cobalt paint with crisp silver trim.',
    paintCost: 55,
    primary: '#1f88f5',
    secondary: '#1255a3',
    accent: '#182433',
    stripe: '#dff4ff',
  },
  {
    id: 'hazard_yellow',
    name: 'HAZARD YELLOW',
    description: 'High-visibility construction yellow built to stand out.',
    paintCost: 55,
    primary: '#f7c920',
    secondary: '#c48d0a',
    accent: '#212121',
    stripe: '#181818',
  },
  {
    id: 'forest_green',
    name: 'FOREST GREEN',
    description: 'Deep pine enamel inspired by backcountry rallies.',
    paintCost: 55,
    primary: '#2da84f',
    secondary: '#1b6f33',
    accent: '#1d241f',
    stripe: '#e8ffdf',
  },
  {
    id: 'sunset_orange',
    name: 'SUNSET ORANGE',
    description: 'Vibrant burnt orange with warm racing highlights.',
    paintCost: 110,
    primary: '#f76e20',
    secondary: '#b83c0c',
    accent: '#211c18',
    stripe: '#ffe9a8',
  },
  {
    id: 'carbon_black',
    name: 'CARBON BLACK',
    description: 'Stealth satin charcoal finish with crimson stripe.',
    paintCost: 110,
    primary: '#2e333d',
    secondary: '#181b21',
    accent: '#0f1217',
    stripe: '#f03e32',
  },
  {
    id: 'royal_purple',
    name: 'ROYAL PURPLE',
    description: 'Glossy violet clearcoat with gold accent trim.',
    paintCost: 110,
    primary: '#8738e0',
    secondary: '#521a94',
    accent: '#1d1626',
    stripe: '#ffd94a',
  },
];

export const DRIVER_SKIN_LIST: DriverSkinDef[] = [
  {
    id: 'newton_bill',
    name: 'NEWTON BILL',
    description: 'The fearless original with his iconic backward red cap.',
    paintCost: 0,
    shirtColor: '#d92f25',
    hatColor: '#e02f26',
    hatStyle: 'cap',
  },
  {
    id: 'stunt_helmet',
    name: 'STUNT HELMET',
    description: 'Glossy open-face stunt helmet with tinted visor.',
    paintCost: 55,
    shirtColor: '#1e7bd6',
    hatColor: '#f5f8fc',
    hatStyle: 'helmet',
    visorColor: '#253140',
  },
  {
    id: 'top_hat',
    name: 'TOP HAT',
    description: 'Dapper gentleman attire worthy of the vintage Automobile.',
    paintCost: 110,
    shirtColor: '#262b33',
    hatColor: '#1a1d24',
    hatStyle: 'top_hat',
  },
  {
    id: 'arctic_parka',
    name: 'ARCTIC PARKA',
    description: 'Fur-trimmed expedition hood for sub-zero climbs.',
    paintCost: 110,
    shirtColor: '#2587bd',
    hatColor: '#37a4e0',
    hatStyle: 'parka',
    visorColor: '#f2f8ff',
  },
  {
    id: 'space_suit',
    name: 'SPACE SUIT',
    description: 'Lunar flight helmet ready for low-gravity multi-flips.',
    paintCost: 110,
    shirtColor: '#e6edf5',
    hatColor: '#f4f8fc',
    hatStyle: 'space',
    visorColor: '#f5a623',
  },
];

export const PET_LIST: PetItemDef[] = [
  {
    id: 'none',
    name: 'NO PET',
    description: 'Travel light and fly solo.',
    paintCost: 0,
    furColor: '#88929e',
    accentColor: '#56606b',
  },
  {
    id: 'dog',
    name: 'DOG',
    description: 'Loyal floppy-eared beagle who bobs cheerfully on every bump.',
    paintCost: 110,
    furColor: '#c98847',
    accentColor: '#f7ead6',
  },
  {
    id: 'squirrel',
    name: 'SQUIRREL',
    description: 'Fluffy-tailed co-pilot with lightning reflexes over jumps.',
    paintCost: 110,
    furColor: '#b55f2d',
    accentColor: '#e8b382',
  },
  {
    id: 'black_cat',
    name: 'BLACK CAT',
    description: 'Sleek midnight feline who always lands on her paws.',
    paintCost: 110,
    furColor: '#23262e',
    accentColor: '#a6e637',
  },
  {
    id: 'rubber_duck',
    name: 'RUBBER DUCK',
    description: 'Squeaky yellow dash companion for maximum morale.',
    paintCost: 110,
    furColor: '#ffd426',
    accentColor: '#f27718',
  },
  {
    id: 'tabby_cat',
    name: 'TABBY CAT',
    description: 'Striped ginger tabby hanging tight across rope bridges.',
    paintCost: 110,
    furColor: '#e08938',
    accentColor: '#fff0d6',
  },
];

export const PEDAL_SKIN_LIST: PedalSkinDef[] = [
  {
    id: 'classic',
    name: 'CLASSIC',
    description: 'Drilled 6-hole brushed steel pedals.',
    paintCost: 0,
    baseColor: '#b5bcc4',
    highlightColor: '#e6ebf0',
    style: 'classic',
  },
  {
    id: 'groove',
    name: 'GROOVE',
    description: 'Bright beach flip-flop grip pattern with neon trim.',
    paintCost: 100,
    baseColor: '#36c2e8',
    highlightColor: '#fff06b',
    style: 'groove',
  },
  {
    id: 'racing',
    name: 'RACING',
    description: 'Lightweight anodized motorsport plates with red accents.',
    paintCost: 200,
    baseColor: '#3a414c',
    highlightColor: '#f03e32',
    style: 'racing',
  },
  {
    id: 'dino_paw',
    name: 'DINO PAW',
    description: 'Prehistoric stompers with carved claw treads.',
    paintCost: 200,
    baseColor: '#48b84c',
    highlightColor: '#b4f054',
    style: 'dino_paw',
  },
  {
    id: 'tread',
    name: 'TREAD',
    description: 'Heavy diamond-plate steel tire tread pads.',
    paintCost: 200,
    baseColor: '#50565f',
    highlightColor: '#a6b0bd',
    style: 'tread',
  },
  {
    id: 'golden_harp',
    name: 'GOLDEN HARP',
    description: 'Ornate solid gold pedals crafted for legend drivers.',
    paintCost: 200,
    baseColor: '#e6ad20',
    highlightColor: '#fff1a3',
    style: 'golden_harp',
  },
];

export const PAINTS_BY_ID: Record<PaintId, PaintItemDef> = PAINT_LIST.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<PaintId, PaintItemDef>
);

export const DRIVER_SKINS_BY_ID: Record<DriverSkinId, DriverSkinDef> = DRIVER_SKIN_LIST.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<DriverSkinId, DriverSkinDef>
);

export const PETS_BY_ID: Record<PetId, PetItemDef> = PET_LIST.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<PetId, PetItemDef>
);

export const PEDALS_BY_ID: Record<PedalSkinId, PedalSkinDef> = PEDAL_SKIN_LIST.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<PedalSkinId, PedalSkinDef>
);
