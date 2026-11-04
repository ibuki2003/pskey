import type Locale from "./type";

const en: Locale = {
  addServer: "Add Server",
  addingServer: "Adding a new server",
  areYouSure: "Are you sure?",
  serverAddConfirmURL: "Please check the server URL.",
  serverAddConfirmSupportedServer:
    "Please check that the URL is correct and points to a Misskey server.",
  cancel: "Cancel",
  close: "Close",
  pressBackAgainToExit: "Press back again to exit",
  reload: "Reload",
  customCSS: "Custom CSS",
  customScripts: "Scripts (JavaScript)",
  delete: "Delete",
  deleteThisServer: "Delete this server",
  deletingServer: "Delete {{serverName}}",
  download: "Download",
  doYouWantToDownload:
    "Do you want to download the file?\n(It may be opened in your browser)",
  enterServerURL: "Enter server URL",
  failedToFetchServer: "Failed to fetch server information.",
  invalidURL: "Invalid URL.",
  saveAndClose: "Save and Close",
  serverConfig: "Server Configurations",
  serverConfigFor: "Configurations for {{serverName}}",
  wrongServerURL: "Wrong server URL.",

  pushNotifications: "Push Notifications",
  becauseOfVersion: "Because of your device's version,",
  pushNotificationsUnsupported: "push notifications are not supported.",
  pushNotificationsAbout:
    "You can receive push notification from Misskey." +
    "Please note that the content of the communication is encrypted, but it is transmitted through PSkey's servers." +
    "App will also use your Misskey login token to set up notifications." +
    'Press the button below to set up notifications with the "currently logged in user".',
  pushNotificationsEnable: "Set up push notifications",
  pushNotificationsUnregisterAbout:
    "Unregister notification settings for the current user.",
  pushNotificationsUnregister: "Unregister push notifications",
  pushNotificationsDeleteAbout:
    "Delete all notification settings from this server.\n" +
    "This operation affects all users of this server.\n" +
    "It is recommended to do this before deleting the server.\n" +
    "Also, if you receive duplicate notifications, try this operation.",
  pushNotificationsDelete: "Delete registration",
  refreshEmojis: "Refresh emojis",
  refreshEmojisAbout:
    "Force refresh emoji cache. The page will be reloaded after that.",
  clearAllData: "Clear all data",
  clearAllDataAbout:
    "Clear all data stored for this server (localStorage), including server information, user accounts. This operation cannot be undone.",

  shareScreen: "Share",
  shareAttach: "Attach ({{count}})",
  shareAttaching: "Loading attachments…",
  shareAttachmentFailed:
    "Could not pass the attachments to the post form. Open the post form and try again.",
  closeShare: "Close sharing",
  shareNoServers:
    "No servers available for sharing. Please add a server in the app.",

  loginRequired: "Login required.",
  errorOccurred: "An error occurred.",
  registrationSuccessful: "Registration successful",
  unregistrationSuccessful: "Unregistration successful",

  aboutPSkey:
    "PSkey is open source software. Support, license information, etc. are available on GitHub.",
  contactToDeveloper:
    "For bug reports, requests, inquiries regarding CSAE, and other matters, please send a message to the developer.",

  notifications: {
    unknown: "Unknown notification",
    reply: `{{userName}} replied to you`,
    renote: `{{userName}} renoted your note`,
    quote: `{{userName}} quoted your note`,
    mention: `{{userName}} mentioned you`,
    follow: `{{userName}} followed you`,
    followRequestAccepted: `{{userName}} accepted your follow request`,
    receiveFollowRequest: `{{userName}} sent you a follow request`,
    pollEnded: "The poll has ended",
    achievementEarned: "You earned an achievement",
    newNoteByUser: "{{userName}} posted a note",
    scheduledNotePosted: "Scheduled note posted",
    scheduledNoteError: "Failed to post scheduled note",
  },

  settings: {
    customize: "Customize",
    experimental: "Experimental",
    info: "About App",
  },
};
export default en;
