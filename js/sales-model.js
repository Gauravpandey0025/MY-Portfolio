// The LightGBM store-sales model, evaluated in the browser.
// Port of src/lib/model.ts from github.com/Gauravpandey0025/US-Sales-Forecasting.
export const FAMILIES = ['AUTOMOTIVE', 'BABY CARE', 'BEAUTY', 'BEVERAGES', 'BOOKS', 'BREAD/BAKERY', 'CELEBRATION', 'CLEANING', 'DAIRY', 'DELI', 'EGGS', 'FROZEN FOODS', 'GROCERY I', 'GROCERY II', 'HARDWARE', 'HOME AND KITCHEN I', 'HOME AND KITCHEN II', 'HOME APPLIANCES', 'HOME CARE', 'LADIESWEAR', 'LAWN AND GARDEN', 'LINGERIE', 'LIQUOR,WINE,BEER', 'MAGAZINES', 'MEATS', 'PERSONAL CARE', 'PET SUPPLIES', 'PLAYERS AND ELECTRONICS', 'POULTRY', 'PREPARED FOODS', 'PRODUCE', 'SCHOOL AND OFFICE SUPPLIES', 'SEAFOOD'];
const CITIES = ['Babahoyo', 'Cayambe', 'Cuenca', 'Daule', 'El Carmen', 'Esmeraldas', 'Guaranda', 'Guayaquil', 'Ibarra', 'Latacunga', 'Libertad', 'Loja', 'Machala', 'Manta', 'Playas', 'Puyo', 'Quevedo', 'Quito', 'Riobamba', 'Salinas', 'Santo Domingo'];

const clean = (s) => s.replace(/[, ]/g, '_');

// Order matters: it is the column order the model was trained on.
export const FEATURES = [
  'store_nbr', 'onpromotion', 'cluster', 'transactions', 'dcoilwtico', 'is_holiday',
  'year', 'month', 'day', 'dayofweek', 'is_weekend', 'weekofyear',
  ...FAMILIES.slice(1).map((f) => clean(`family_${f}`)),
  ...CITIES.map((c) => clean(`city_${c}`)),
  'type_B', 'type_C', 'type_D', 'type_E',
  ...['Bridge', 'Event', 'Holiday', 'None', 'Transfer', 'Work_Day'].map((h) => `holiday_type_${h}`),
  'locale_National', 'locale_None', 'locale_Regional', 'store_closed',
];
const INDEX = new Map(FEATURES.map((f, i) => [f, i]));

export function parseModel(buffer) {
  const v = new DataView(buffer);
  if (v.getUint32(0, true) !== 0x4c47424d) throw new Error('Invalid model file');
  const count = v.getUint32(4, true);
  let o = 12;
  const read = (n, size, get, Type) => {
    const a = new Type(n);
    for (let i = 0; i < n; i++, o += size) a[i] = v[get](o, true);
    return a;
  };
  return Array.from({ length: count }, () => {
    const n = v.getUint32(o, true), leaves = v.getUint32(o + 4, true);
    o += 8;
    return {
      feature: read(n, 2, 'getInt16', Int16Array),
      threshold: read(n, 8, 'getFloat64', Float64Array),
      left: read(n, 4, 'getInt32', Int32Array),
      right: read(n, 4, 'getInt32', Int32Array),
      leaf: read(leaves, 8, 'getFloat64', Float64Array),
    };
  });
}

function isoWeek(date) {
  const d = new Date(date);
  d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
  return Math.ceil(((d - Date.UTC(d.getUTCFullYear(), 0, 1)) / 864e5 + 1) / 7);
}

export function featureRow({ date, store, cluster, city, type, family, promo, transactions, oil, holiday }) {
  const row = new Float64Array(FEATURES.length);
  const set = (name, value) => { const i = INDEX.get(name); if (i !== undefined) row[i] = value; };
  const d = new Date(`${date}T00:00:00Z`);
  const dow = (d.getUTCDay() + 6) % 7;
  set('store_nbr', store); set('cluster', cluster); set('onpromotion', promo);
  set('transactions', transactions); set('dcoilwtico', oil); set('is_holiday', holiday ? 1 : 0);
  set('year', d.getUTCFullYear()); set('month', d.getUTCMonth() + 1); set('day', d.getUTCDate());
  set('dayofweek', dow); set('is_weekend', dow >= 5 ? 1 : 0); set('weekofyear', isoWeek(d));
  set('store_closed', transactions === 0 ? 1 : 0);
  set(clean(`family_${family}`), 1); set(clean(`city_${city}`), 1); set(`type_${type}`, 1);
  set(holiday ? 'holiday_type_Holiday' : 'holiday_type_None', 1);
  set(holiday ? 'locale_National' : 'locale_None', 1);
  return row;
}

export function predictRow(trees, row) {
  let sum = 0;
  for (const t of trees) {
    let node = t.feature.length ? 0 : -1;
    while (node >= 0) node = row[t.feature[node]] <= t.threshold[node] ? t.left[node] : t.right[node];
    sum += t.leaf[-node - 1];
  }
  return Math.max(0, Math.expm1(sum)); // trained on log1p(sales)
}

export const predictSales = (trees, input) => predictRow(trees, featureRow(input));
