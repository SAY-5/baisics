import { createEmailLayout } from './layout';

interface FoodItem {
  type: 'recipe' | 'staple';
  name: string;
  emoji: string | null;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  ingredients?: Array<{ name: string }>;
}

interface BuddyFoodsDigestProps {
  recipientName: string;
  buddyName: string;
  items: FoodItem[];
}

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function renderFoodCard(item: FoodItem): string {
  const icon = item.emoji || (item.type === 'recipe' ? '🍳' : '📌');
  const badge = item.type === 'staple'
    ? '<span style="display:inline-block;background:#F1F5F9;color:#64748B;font-size:11px;padding:2px 6px;border-radius:4px;margin-left:8px;">staple</span>'
    : '';

  const ingredientsList = item.type === 'recipe' && item.ingredients && item.ingredients.length > 0
    ? `
      <div style="margin-top:8px;padding-top:8px;border-top:1px solid #F1F5F9;">
        <div style="font-size:11px;color:#94A3B8;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:4px;">Ingredients</div>
        <div style="font-size:13px;color:#64748B;">
          ${item.ingredients.map(i => esc(i.name)).join(' &middot; ')}
        </div>
      </div>`
    : '';

  return `
    <div style="background:#F8FAFC;border-radius:12px;padding:16px;margin-bottom:12px;">
      <div style="font-size:16px;font-weight:600;color:#0F172A;margin-bottom:6px;">
        ${icon} ${esc(item.name)}${badge}
      </div>
      <div style="font-size:14px;color:#64748B;">
        <span style="font-weight:600;color:#0F172A;">${Math.round(item.calories)} cal</span>
        &nbsp;&middot;&nbsp;
        <span style="color:#16A34A;">${Math.round(item.protein)}g P</span>
        &nbsp;&middot;&nbsp;
        <span style="color:#D97706;">${Math.round(item.carbs)}g C</span>
        &nbsp;&middot;&nbsp;
        <span style="color:#2563EB;">${Math.round(item.fat)}g F</span>
      </div>
      ${ingredientsList}
    </div>`;
}

export function createBuddyNewFoodsEmail({ recipientName, buddyName, items }: BuddyFoodsDigestProps): { subject: string; html: string } {
  const itemCount = items.length;
  const safeBuddy = esc(buddyName);
  const safeRecipient = esc(recipientName);
  const subject = `${buddyName} added ${itemCount} new ${itemCount === 1 ? 'item' : 'items'} to your shared pantry`;

  const foodCards = items.map(renderFoodCard).join('');

  const content = `
    <h1>New foods from ${safeBuddy}</h1>
    <p>Hey ${safeRecipient}, ${safeBuddy} added some new items to your shared pantry. They're ready to use in your food log.</p>
    ${foodCards}
  `;

  const html = createEmailLayout({
    subject,
    preheader: `${buddyName} added ${itemCount} new ${itemCount === 1 ? 'item' : 'items'}`,
    content,
    callToAction: {
      text: 'Open baisics',
      url: 'https://baisics.app/nutrition',
    },
  });

  return { subject, html };
}
