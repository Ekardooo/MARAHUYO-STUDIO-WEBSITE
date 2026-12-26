/** Home: what needs the studio today, and every open order on its step. */
import { api, button, count, h, linkTo, nothing, peso, put, sun } from '../lib/ui.js';
import { badges, refresh } from '../main.js';
import { STEPS, thumb } from './orders.js';

const hello = () => {
  const hour = Number(new Date().toLocaleString('en-US', { timeZone: 'Asia/Manila', hour: 'numeric', hourCycle: 'h23' }));
  return hour < 11 ? 'Magandang umaga' : hour < 13 ? 'Magandang tanghali' : hour < 18 ? 'Magandang hapon' : 'Magandang gabi';
};

export async function page(view) {
  const data = await api('home');
  badges({ messages: data.messages, complaints: data.complaints, reviews: data.reviews });
  const waits = [
    [data.messages, 'new message', 'new messages', '#/messages'], [data.complaints, 'complaint to fix', 'complaints to fix', '#/complaints'], [data.reviews, 'review to check', 'reviews to check', '#/reviews'],
  ].filter(([n]) => n);

  const card = (order) => {
    const at = STEPS.findIndex(([key]) => key === order.stage); const next = STEPS[at + 1];
    return h('li.job', h('a', { href: `#/orders/${order.id}` }, thumb(order), h('span', h('b', order.who), h('small', `${order.name}, ${order.items.map((i) => i.title).join(', ')}`), order.owed > 0 && h('small.owed', `${peso(order.owed)} not paid yet`))),
      next ? button(`Move to ${next[1].toLowerCase()}`, { kind: 'quiet' }, async () => { await api(`orders/${order.id}/stage`, { stage: next[0] }); await refresh(); }) : linkTo('Mark as sent', `#/orders/${order.id}`, { kind: 'quiet' }));
  };
  put(view,
    h('header.top', h('h1', hello()), h('div.acts', linkTo('Make an order code', '#/codes/new', { kind: 'main' }), linkTo('Make vouchers', '#/vouchers/new'))),
    h('section.today', h('div.waits', waits.length ? waits.map(([n, one, many, to]) => h('a', { href: to }, h('b', n), h('span', n === 1 ? one : many))) : h('p', 'No messages, complaints or reviews are waiting.')),
      h('p.month', h('span', 'Last 30 days'), h('b', `${peso(data.month.money)}${data.month.more ? '+' : ''}`), h('span', `from ${count(data.month.orders, 'order')}${data.month.more ? ' or more' : ''}`))),
    h('h2', 'On the bench'),
    data.open.length ? h('div.bench', STEPS.map(([key, name], i) => {
      const jobs = data.open.filter((o) => o.stage === key);
      return h('section', { class: jobs.length ? '' : 'empty' }, h('h3', sun(i + 1), name, h('span', jobs.length || '')), h('ul', jobs.map(card)));
    })) : nothing('No open orders', 'New orders from the shop show up here by themselves.'),
    data.more && h('p.note', 'Only the 50 newest open orders are here. ', h('a', { href: '#/orders?filter=open' }, 'See all of them')),
  );
}
