import type { esPrivacy } from './es.privacy';

/** Texts for privacy and account deletion. */
export const enPrivacy: Record<keyof typeof esPrivacy, string> = {
  'user.deleted': 'Deleted user',
  'privacy.intro':
    'We keep the bare minimum so you can play. Here is what it is, what we use it for and how to delete it.',
  'privacy.stored.title': 'What we keep and why',
  'privacy.stored.login':
    'Your email and your Google account identifier: they are only used so you can log in, and are never shown to anyone. We only ask for the openid, email and profile permissions.',
  'privacy.stored.username':
    'Your username: it is public and appears in your games, your tournaments and your profile.',
  'privacy.stored.elo':
    'Your declared Elo, if you set it: it shows on your profile and is used for the handicap and tournament seeding.',
  'privacy.stored.prefs': 'Your theme, language and sound preferences: so they follow you across your devices.',
  'privacy.stored.games':
    'Your games and tournaments: players, moves with their times, time control, result and reason. They are public by link, also live.',
  'privacy.stored.analyses': 'Your game analyses: they are private, only you can see them.',
  'privacy.cookies.title': 'Cookies and data in your browser',
  'privacy.cookies.session':
    'We use a single cookie, the session one: it lasts 30 days and is only used to keep you logged in.',
  'privacy.cookies.none': 'We use no third-party cookies, advertising or tracking.',
  'privacy.cookies.local':
    'Your theme, language and sound are also kept in this browser (localStorage), with or without an account.',
  'privacy.sharing.title': 'Who we share it with',
  'privacy.sharing.body':
    'We do not share your data with anyone. Only the infrastructure that runs Menscacs (Cloudflare) and Google, for logging in, are involved.',
  'privacy.delete.title': 'Deleting your account',
  'privacy.delete.how': 'You can delete your account at any time from the settings.',
  'privacy.delete.removed':
    'Your email, Google identity, sessions, Elo, preferences and analyses are deleted, and you are removed from tournaments that have not started yet.',
  'privacy.delete.kept':
    'Your games and tournaments stay, since they also belong to your opponents, but they show you as "Deleted user". Games in progress carry on and you lose them on time.',
  'privacy.delete.name': 'Your username becomes free: someone else can pick it.',
  'privacy.delete.irreversible': 'This cannot be undone.',
  'privacy.delete.link': 'Go to settings',
  'settings.delete.title': 'Delete account',
  'settings.delete.help':
    'Deletes your email, Google identity, sessions, Elo, preferences and analyses. Your games and tournaments stay as "Deleted user". This cannot be undone.',
  'settings.delete.privacy': 'More about what we keep',
  'settings.delete.button': 'Delete my account',
  'settings.delete.confirmTitle': 'Delete your account?',
  'settings.delete.confirmBody':
    'Your email, Elo, preferences and analyses are deleted, and your username becomes free. Your games and tournaments stay as "Deleted user". This cannot be undone.',
  'settings.delete.confirm': 'Yes, delete my account',
  'settings.delete.cancel': 'Cancel',
};
