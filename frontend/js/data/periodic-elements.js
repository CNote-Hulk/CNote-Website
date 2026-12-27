// Periodic table data: symbol | Romanian name | English name | atomic mass (u = g/mol).
// Z is the index + 1. Masses are IUPAC conventional values rounded to 4-5 significant
// figures; for elements with no stable isotope the mass number of the longest-lived
// isotope is given (flagged by `radioactive` below).
const RAW = `H|Hidrogen|Hydrogen|1.008
He|Heliu|Helium|4.0026
Li|Litiu|Lithium|6.94
Be|Beriliu|Beryllium|9.0122
B|Bor|Boron|10.81
C|Carbon|Carbon|12.011
N|Azot|Nitrogen|14.007
O|Oxigen|Oxygen|15.999
F|Fluor|Fluorine|18.998
Ne|Neon|Neon|20.180
Na|Sodiu|Sodium|22.990
Mg|Magneziu|Magnesium|24.305
Al|Aluminiu|Aluminium|26.982
Si|Siliciu|Silicon|28.085
P|Fosfor|Phosphorus|30.974
S|Sulf|Sulfur|32.06
Cl|Clor|Chlorine|35.45
Ar|Argon|Argon|39.948
K|Potasiu|Potassium|39.098
Ca|Calciu|Calcium|40.078
Sc|Scandiu|Scandium|44.956
Ti|Titan|Titanium|47.867
V|Vanadiu|Vanadium|50.942
Cr|Crom|Chromium|51.996
Mn|Mangan|Manganese|54.938
Fe|Fier|Iron|55.845
Co|Cobalt|Cobalt|58.933
Ni|Nichel|Nickel|58.693
Cu|Cupru|Copper|63.546
Zn|Zinc|Zinc|65.38
Ga|Galiu|Gallium|69.723
Ge|Germaniu|Germanium|72.630
As|Arsen|Arsenic|74.922
Se|Seleniu|Selenium|78.971
Br|Brom|Bromine|79.904
Kr|Kripton|Krypton|83.798
Rb|Rubidiu|Rubidium|85.468
Sr|Stronțiu|Strontium|87.62
Y|Ytriu|Yttrium|88.906
Zr|Zirconiu|Zirconium|91.224
Nb|Niobiu|Niobium|92.906
Mo|Molibden|Molybdenum|95.95
Tc|Technețiu|Technetium|98
Ru|Ruteniu|Ruthenium|101.07
Rh|Rodiu|Rhodium|102.91
Pd|Paladiu|Palladium|106.42
Ag|Argint|Silver|107.87
Cd|Cadmiu|Cadmium|112.41
In|Indiu|Indium|114.82
Sn|Staniu|Tin|118.71
Sb|Stibiu|Antimony|121.76
Te|Teluriu|Tellurium|127.60
I|Iod|Iodine|126.90
Xe|Xenon|Xenon|131.29
Cs|Cesiu|Caesium|132.91
Ba|Bariu|Barium|137.33
La|Lantan|Lanthanum|138.91
Ce|Ceriu|Cerium|140.12
Pr|Praseodim|Praseodymium|140.91
Nd|Neodim|Neodymium|144.24
Pm|Promețiu|Promethium|145
Sm|Samariu|Samarium|150.36
Eu|Europiu|Europium|151.96
Gd|Gadoliniu|Gadolinium|157.25
Tb|Terbiu|Terbium|158.93
Dy|Disprosiu|Dysprosium|162.50
Ho|Holmiu|Holmium|164.93
Er|Erbiu|Erbium|167.26
Tm|Tuliu|Thulium|168.93
Yb|Yterbiu|Ytterbium|173.05
Lu|Lutețiu|Lutetium|174.97
Hf|Hafniu|Hafnium|178.49
Ta|Tantal|Tantalum|180.95
W|Wolfram|Tungsten|183.84
Re|Reniu|Rhenium|186.21
Os|Osmiu|Osmium|190.23
Ir|Iridiu|Iridium|192.22
Pt|Platină|Platinum|195.08
Au|Aur|Gold|196.97
Hg|Mercur|Mercury|200.59
Tl|Taliu|Thallium|204.38
Pb|Plumb|Lead|207.2
Bi|Bismut|Bismuth|208.98
Po|Poloniu|Polonium|209
At|Astatiniu|Astatine|210
Rn|Radon|Radon|222
Fr|Franciu|Francium|223
Ra|Radiu|Radium|226
Ac|Actiniu|Actinium|227
Th|Toriu|Thorium|232.04
Pa|Protactiniu|Protactinium|231.04
U|Uraniu|Uranium|238.03
Np|Neptuniu|Neptunium|237
Pu|Plutoniu|Plutonium|244
Am|Americiu|Americium|243
Cm|Curiu|Curium|247
Bk|Berkeliu|Berkelium|247
Cf|Californiu|Californium|251
Es|Einsteiniu|Einsteinium|252
Fm|Fermiu|Fermium|257
Md|Mendeleviu|Mendelevium|258
No|Nobeliu|Nobelium|259
Lr|Lawrenciu|Lawrencium|266
Rf|Rutherfordiu|Rutherfordium|267
Db|Dubniu|Dubnium|268
Sg|Seaborgiu|Seaborgium|269
Bh|Bohriu|Bohrium|270
Hs|Hasiu|Hassium|277
Mt|Meitneriu|Meitnerium|278
Ds|Darmstadtiu|Darmstadtium|281
Rg|Roentgeniu|Roentgenium|282
Cn|Coperniciu|Copernicium|285
Nh|Nihoniu|Nihonium|286
Fl|Fleroviu|Flerovium|289
Mc|Moscoviu|Moscovium|290
Lv|Livermoriu|Livermorium|293
Ts|Tennessin|Tennessine|294
Og|Oganeson|Oganesson|294`;

const STABLE_NO_ISOTOPE = new Set([43, 61, ...Array.from({ length: 118 - 83 }, (_, i) => 84 + i)].filter(z => z !== 90 && z !== 91 && z !== 92));

function categoryOf(z) {
    if ([3, 11, 19, 37, 55, 87].includes(z)) return 'alkali';
    if ([4, 12, 20, 38, 56, 88].includes(z)) return 'alkaline';
    if (z >= 57 && z <= 71 && z !== 71) return 'lanthanide';
    if (z >= 89 && z <= 103 && z !== 103) return 'actinide';
    if ([5, 14, 32, 33, 51, 52].includes(z)) return 'metalloid';
    if ([9, 17, 35, 53, 85, 117].includes(z)) return 'halogen';
    if ([2, 10, 18, 36, 54, 86, 118].includes(z)) return 'noble';
    if ([1, 6, 7, 8, 15, 16, 34].includes(z)) return 'nonmetal';
    if ([13, 31, 49, 50, 81, 82, 83, 84, 113, 114, 115, 116].includes(z)) return 'post';
    return 'transition';
}

// Grid position (row 1-7 main table, 9-10 for the f-block, col 1-18).
function positionOf(z) {
    if ((z >= 57 && z <= 70)) return { row: 9, col: z - 57 + 3 };
    if ((z >= 89 && z <= 102)) return { row: 10, col: z - 89 + 3 };
    if (z === 1) return { row: 1, col: 1 };
    if (z === 2) return { row: 1, col: 18 };
    const ranges = [[3, 4, 2, 1], [5, 10, 2, 13], [11, 12, 3, 1], [13, 18, 3, 13], [19, 36, 4, 1], [37, 54, 5, 1], [55, 56, 6, 1], [71, 86, 6, 3], [87, 88, 7, 1], [103, 118, 7, 3]];
    for (const [a, b, row, col0] of ranges) if (z >= a && z <= b) return { row, col: col0 + (z - a) };
    if (z >= 72 && z <= 86) return { row: 6, col: 4 + (z - 72) };
    if (z >= 104 && z <= 118) return { row: 7, col: 4 + (z - 104) };
    return { row: 1, col: 1 };
}

export const ELEMENTS = RAW.split('\n').map((line, i) => {
    const [symbol, ro, en, mass] = line.split('|');
    const z = i + 1;
    return { z, symbol, ro, en, mass: parseFloat(mass), massText: mass, category: categoryOf(z), radioactive: STABLE_NO_ISOTOPE.has(z), ...positionOf(z) };
});
