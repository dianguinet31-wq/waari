// Produits d'exemple pour essayer l'application (prix indicatifs, à remplacer par les vôtres).
import { saveProduct } from './core.js';

const EXAMPLES = [
  { name: 'Sucre en poudre', unit: 'kg', cost: 600, price: 700, stock: 48, minStock: 10, category: 'Alimentation', packSize: 50, packName: 'sac', packPrice: 33000 },
  { name: 'Riz brisé', unit: 'kg', cost: 420, price: 500, stock: 120, minStock: 25, category: 'Alimentation', packSize: 50, packName: 'sac', packPrice: 23500 },
  { name: 'Huile 1 litre', unit: 'bidon', cost: 1100, price: 1300, stock: 18, minStock: 6, category: 'Alimentation' },
  { name: 'Lait en poudre 400 g', unit: 'boîte', cost: 1800, price: 2200, stock: 4, minStock: 5, category: 'Alimentation' },
  { name: 'Savon', unit: 'pièce', cost: 275, price: 350, stock: 60, minStock: 12, category: 'Hygiène', packSize: 24, packName: 'carton', packPrice: 7800 },
  { name: 'Thé vert', unit: 'paquet', cost: 150, price: 200, stock: 75, minStock: 20, category: 'Alimentation' },
];

export function addExamples(state, now = Date.now()) {
  for (const p of EXAMPLES) {
    if (!state.products.some((x) => !x.archived && x.name === p.name)) saveProduct(state, p, now);
  }
}
