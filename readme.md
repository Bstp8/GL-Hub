# GL Hub

**A desktop Gmail client built with Electron, HTML, CSS and JavaScript.**

GL Hub is a lightweight desktop application designed to provide a simple and modern way to manage your Gmail inbox directly from your computer.

The application uses Electron for its desktop environment and the Gmail API for email management.

---

## ✨ Features

- Gmail account connection using Google OAuth 2.0.
- Inbox synchronization.
- Email listing and reading.
- Mark emails as read.
- Delete emails.
- Compose and send emails.
- Email attachment support.
- Desktop application built with Electron.
- Cross-platform support (Windows and Linux).

---

## 🛠️ Technologies

| Technology | Purpose |
|---|---|
| HTML5 | Application structure |
| CSS3 | User interface |
| JavaScript | Application logic |
| Electron | Desktop application framework |
| Node.js | JavaScript runtime |
| npm | Package management |
| Gmail API | Email management |
| Google OAuth 2.0 | Authentication |

---

# 📋 Requirements

Before installing GL Hub, make sure you have the following tools installed:

- Node.js (LTS version recommended)
- npm (included with Node.js)
- Git
- A Google account
- A Google Cloud project

### 1. Install Node.js and npm

Download Node.js from:

https://nodejs.org/

Choose the LTS version.

Verify the installation:

```bash
node -v
npm -v
```

### 2. Install Git

Download Git:

https://git-scm.com/

Verify the installation:

```bash
git --version
```

---

# 📥 Installation

### 1. Clone the repository

Open your terminal and run:

```bash
git clone YOUR_REPOSITORY_URL
```

Navigate to the project directory:

```bash
cd GL-Hub
```

### 2. Install dependencies

Install all required packages:

```bash
npm install
```

This command automatically installs the dependencies defined in `package.json`, including Electron and the other required packages.

### 3. Configure Google Gmail API

GL Hub requires Google OAuth credentials to connect to Gmail.

Follow the instructions below to configure your own Google Cloud project.

---

# 📧 Gmail API Configuration

### Step 1. Create a Google Cloud project

1. Open https://console.cloud.google.com/
2. Sign in with your Google account.
3. Create a new Google Cloud project.
4. Give your project a name.

### Step 2. Enable Gmail API

1. Open the API Library.
2. Search for **Gmail API**.
3. Select Gmail API.
4. Click **Enable**.

### Step 3. Configure Google OAuth

1. Open Google Auth Platform.
2. Configure the application branding.
3. Configure the audience.
4. Add the required Gmail permissions (OAuth scopes).
5. Configure the test users if your application is in testing mode.

### Step 4. Create OAuth credentials

1. Open Google Auth Platform → Clients.
2. Click **Create Client**.
3. Select **Desktop app** as the application type.
4. Give your OAuth client a name.
5. Create the client.
6. Download the JSON credentials file.

### Step 5. Add your credentials to GL Hub

Place your downloaded credentials file in the location expected by the application.

For the current project configuration, the expected filename is:

```text
credentials.json
```

Make sure the filename matches the path configured in `gmail.js`.

**Important:** Never upload your Google credentials or authentication tokens to GitHub.

Each user must configure their own Google Cloud OAuth credentials.

---

# 🚀 Launch GL Hub

Once the dependencies and Google credentials are configured, start the application.

Run:

```bash
npm start
```

Electron will launch the GL Hub desktop application.

On Linux, the current development configuration also uses:

```bash
npm start
```

---

# 🖥️ Platform Support

### Linux

Recommended environment:
- Ubuntu
- Debian-based distributions

Installation:

```bash
git clone YOUR_REPOSITORY_URL
cd GL-Hub
npm install
npm start
```

### Windows

Recommended environment:
- Windows 10
- Windows 11

Open PowerShell or Command Prompt:

```powershell
git clone YOUR_REPOSITORY_URL
cd GL-Hub
npm install
npm start
```

---

# 📁 Project Structure

The main application files are organized as follows:

```text
GL-Hub/
│
├── src/
│   ├── main.js
│   ├── preload.js
│   ├── gmail.js
│   │
│   ├── index.html
│   ├── mail.html
│   ├── compose.html
│   │
│   ├── css/
│   ├── js/
│   └── assets/
│
├── package.json
├── package-lock.json
├── .gitignore
│
└── README.md
```

*Note: The structure above illustrates the main application components. Some folders may vary depending on the repository version.*

---

# 🔐 Security

GL Hub uses Google OAuth 2.0 to authenticate Gmail accounts.

For security reasons, sensitive files must never be committed to the repository.

Add the following entries to your `.gitignore`:

```gitignore
node_modules/

credentials.json
credi.json
token.json
tokens.json

.env
.env.*

```

Never share:
- Google OAuth client secrets.
- Access tokens.
- Refresh tokens.
- Private API credentials.

Each developer should create and configure their own Google Cloud credentials.

---

# 🐛 Troubleshooting

### Electron does not start

Try reinstalling the dependencies:

```bash
rm -rf node_modules package-lock.json
npm install
```

On Windows PowerShell:

```powershell
Remove-Item node_modules -Recurse -Force
Remove-Item package-lock.json -Force
npm install
```

### Gmail authentication fails

Check the following:

- Gmail API is enabled.
- OAuth credentials are correctly configured.
- The credentials filename matches the application configuration.
- Your Google account is authorized as a test user if required.
- The requested OAuth scopes are configured correctly.

### Missing dependencies

Run:

```bash
npm install
```

---

# 📚 Useful Documentation

- [Node.js](https://nodejs.org/)
- [npm](https://www.npmjs.com/)
- [Electron Documentation](https://www.electronjs.org/docs/latest/)
- [Gmail API Documentation](https://developers.google.com/workspace/gmail/api)
- [Google Cloud Console](https://console.cloud.google.com/)
- [Google OAuth Documentation](https://developers.google.com/identity/protocols/oauth2)

---

# 📄 License

This project is distributed under the license specified in the repository.

---

**GL Hub — Your Gmail, directly on your desktop.**