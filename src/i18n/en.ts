import type { Dictionary } from './index';

export const en: Dictionary = {
  appName: 'Markdown Studio',
  appSubtitle: 'Notes and documentation editor',
  skipToContent: 'Skip to content',
  untitled: 'Untitled',

  viewMode: 'View mode',
  viewEditor: 'Editor',
  viewPreview: 'Preview',
  viewSplit: 'Split',

  appTheme: 'App theme',
  themeLight: 'Light',
  themeDark: 'Dark',
  themeSystem: 'System',
  language: 'Language',

  openMenu: 'Open menu',
  showSidebar: 'Show sidebar',
  hideSidebar: 'Hide sidebar',
  sidebar: 'Sidebar',
  documents: 'Documents',
  application: 'Application',

  settings: 'Settings',
  accessibility: 'Accessibility',
  about: 'About',
  close: 'Close',

  editorLabel: 'Markdown editor',
  editorPlaceholder: 'Write in Markdown',
  previewEmpty: 'The preview appears here as you type in the editor.',
  previewPlain: 'Plain text',

  statistics: 'Document statistics',
  words: (n) => (n === 1 ? '1 word' : `${n} words`),
  characters: (n) => (n === 1 ? '1 character' : `${n} characters`),
  readingTime: (min) => `${min} min read`,

  statusClean: 'No changes',
  statusMemory: 'Not saved. The text is lost when you close the tab.',

  errorEditor: 'The editor failed. Your text is still here and you can keep writing.',
  errorPreview: 'The preview failed. Your text was not affected.',
  errorDialog: 'This window failed. Your text was not affected.',
  retry: 'Try again',

  a11yKeyboard: 'Keyboard',
  a11yTab: 'Tab and Shift+Tab move through the controls and also leave the editor.',
  a11yArrows: 'The arrow keys change the option in the view selector.',
  a11yEscape: 'Escape closes windows and the menu.',
  a11yDisplay: 'Display',
  a11yMotion: 'Transitions are turned off if your system asks for reduced motion.',
  a11yTheme: "The System theme follows your device's light or dark preference.",

  aboutVersion: (version) => `Version ${version}`,
  aboutPrivacy: 'Your text never leaves this device.',
  aboutLicense: 'Free software under the MIT license.',
};
