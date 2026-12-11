// Runs every minute, sends any alerts that just became due.
import { getStore } from '@netlify/blobs';
import webpush from 'web-push';
import { runNotify } from '../lib/notify-core.mjs';

export default async () => {
  if (!process.env.VAPID_PUBLIC_KEY || !process.env.VAPID_PRIVATE_KEY) return new Response('vapid keys missing', { status: 500 });
  webpush.setVapidDetails(process.env.VAPID_SUBJECT || 'mailto:admin@example.com', process.env.VAPID_PUBLIC_KEY, process.env.VAPID_PRIVATE_KEY);
  const sent = await runNotify({
    store: getStore('family'),
    send: (sub, payload) => webpush.sendNotification({ endpoint: sub.endpoint, keys: sub.keys }, JSON.stringify(payload), { TTL: 600, urgency: 'high' })
  });
  return new Response('sent ' + sent);
};
export const config = { schedule: '* * * * *' };
