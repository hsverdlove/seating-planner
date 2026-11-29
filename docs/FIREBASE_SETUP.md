# Firebase setup

The seating planner works with no Firebase config. Sign-in, sharing, and cloud projects appear only after these six values are set. The web config is public. Do not put a service-account key in the repository.

GitHub repository variables (Settings → Secrets and variables → Actions → Variables):

- `VITE_FIREBASE_API_KEY`
- `VITE_FIREBASE_AUTH_DOMAIN`
- `VITE_FIREBASE_PROJECT_ID`
- `VITE_FIREBASE_STORAGE_BUCKET`
- `VITE_FIREBASE_MESSAGING_SENDER_ID`
- `VITE_FIREBASE_APP_ID`

The next push to `main` bakes whatever is stored there into the Pages build. Empty variables leave the cloud UI hidden.

Sync writes the plan and the member list as separate fields. Two people editing the floor plan: the later save replaces the plan. A share change does not wipe a layout save that landed in between. Undo history stays in the browser. A newer cloud copy replaces the open plan and clears that browser's undo stack.

## Create the project

1. Open https://console.firebase.google.com/ and sign in with the Google account that should own it.
2. Click **Create a project**. Name it (for example `seating-planner`). Leave Google Analytics off. Click through **Create project**.
3. On the project overview, click the **</>** web icon. App nickname: `seating-planner`. Do not check Firebase Hosting. Click **Register app**.
4. Copy the `firebaseConfig` object. You will paste its fields into the six variables above. `apiKey`, `authDomain`, `projectId`, `storageBucket`, `messagingSenderId`, and `appId` match those names with a `VITE_FIREBASE_` prefix. Click **Continue** until the wizard closes.

## Google sign-in

1. In the left menu open **Build → Authentication**. Click **Get started**.
2. Choose **Google**, turn **Enable** on, pick a support email, and click **Save**.
3. Open the **Settings** tab, then **Authorized domains**. Click **Add domain** and enter `hsverdlove.github.io`. Save. `localhost` is already there.

## Firestore

1. In the left menu open **Build → Firestore Database**. Click **Create database**.
2. Choose **Production mode** (rules start locked). Click **Next**. Pick a region close to you. Click **Enable**.

## Rules

From this repo, with the [Firebase CLI](https://firebase.google.com/docs/cli) logged in (`firebase login`):

```bash
firebase use --add
firebase deploy --only firestore:rules
```

`firebase use --add` selects the project you just created. The rules file is `firestore.rules`.

Or paste that file into **Firestore → Rules** in the console and click **Publish**.

A signed-out visitor cannot read or write anything. A signed-in person can open a project only when their verified Google email is on that project's list. The owner is the account that uploaded it. Only the owner can add or remove emails or delete the project. Members can edit the plan.

## Invite addresses

Type the guest's Google email the way Google shows it, usually all lowercase. The owner does not need to be typed again.
