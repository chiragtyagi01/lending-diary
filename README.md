# 📔 Lending Diary

> A modern, responsive web application for seamlessly tracking personal loans, calculating interest, and visualizing repayment schedules.

Lending Diary is a full-stack personal finance dashboard built to replace complex spreadsheets. It provides real-time insights into outstanding balances, earned interest, and upcoming EMI (Equated Monthly Installment) projections through an intuitive, dark-mode optimized interface.

<p align="center">
  <a href="https://github.com/chiragtyagi01/lending-diary/stargazers"><img src="https://img.shields.io/github/stars/chiragtyagi01/lending-diary?style=for-the-badge" alt="Stars"></a>
  <a href="https://github.com/chiragtyagi01/lending-diary/network/members"><img src="https://img.shields.io/github/forks/chiragtyagi01/lending-diary?style=for-the-badge" alt="Forks"></a>
  <a href="https://github.com/chiragtyagi01/lending-diary/issues"><img src="https://img.shields.io/github/issues/chiragtyagi01/lending-diary?style=for-the-badge" alt="Issues"></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/chiragtyagi01/lending-diary?style=for-the-badge" alt="License"></a>
</p>

<p align="center">
  <b>⭐ If you find this project useful, please consider giving it a star — it really helps! ⭐</b>
</p>

---

## ✨ Features

- **Secure Authentication:** Robust user login and registration powered by Supabase Auth, featuring seamless Google OAuth integration and fully keyboard-accessible forms.
- **Interactive Dashboard:** Instant visibility into key metrics including Total Lent, Outstanding Balance, Interest Earned, and Total Repaid.
- **Data Visualization:**
  - **Portfolio Split:** Donut charts detailing the ratio of principal to expected interest.
  - **EMI Projections:** 6-month forward-looking bar charts predicting upcoming repayment schedules.
- **Advanced Loan Management:**
  - Search, filter, and sort loans dynamically by status (Active, Overdue, Paid), amount, and date.
  - Enterprise-grade **infinite scrolling** for handling large datasets without performance degradation.
- **Polished UX:** Smooth progressive rendering with custom skeleton loading states and full dark/light mode support via Tailwind CSS.

---

## 🛠 Tech Stack

- **Framework:** [Next.js](https://nextjs.org/) (App Router)
- **Language:** [TypeScript](https://www.typescriptlang.org/)
- **Styling:** [Tailwind CSS](https://tailwindcss.com/)
- **Backend & Database:** [Supabase](https://supabase.com/) (PostgreSQL)
- **Authentication:** Supabase Auth (SSR configured)
- **Icons & Assets:** Custom SVGs and local assets

---

## 🚀 Getting Started

Follow these steps to set up the project locally on your machine.

### Prerequisites

Ensure you have the following installed:

- [Node.js](https://nodejs.org/) (v18.0.0 or higher)
- npm or yarn package manager
- A [Supabase](https://supabase.com/) account and project

### Installation

1. **Clone the repository:**
   ```bash
   git clone https://github.com/chiragtyagi01/lending-diary.git
   cd lending-diary
   ```

2. **Install dependencies:**
   ```bash
   npm install
   # or
   yarn install
   ```

3. **Configure environment variables:**

   Create a `.env.local` file in the root directory and add your Supabase project credentials:
   ```bash
   NEXT_PUBLIC_SUPABASE_URL=your_supabase_project_url
   NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key
   ```

4. **Run the development server:**
   ```bash
   npm run dev
   # or
   yarn dev
   ```

5. **Open the application:**

   Navigate to [http://localhost:3000](http://localhost:3000) in your browser to view the app.

---

## 🌐 Deployment

Lending Diary is deployed and live on **Vercel**.

🔗 **Live App:** [lending-diary.vercel.app](https://lending-diary.vercel.app) <!-- update with your actual production URL -->

### Deploy Your Own

You can deploy your own instance of Lending Diary in just a few clicks:

1. Fork this repository.
2. Import the project into [Vercel](https://vercel.com/new).
3. Add the following environment variables in your Vercel project settings:
   ```bash
   NEXT_PUBLIC_SUPABASE_URL=your_supabase_project_url
   NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key
   ```
4. Click **Deploy** — Vercel will automatically build and host your app.

> **Note:** Make sure your Supabase project has the correct **Site URL** and **Redirect URLs** configured under Authentication settings so Google OAuth and password-reset flows work correctly in production.

---

## 📂 Project Structure

```
lending-diary/
├── app/
│   ├── auth/              # OAuth callback routing
│   ├── login/             # Accessible Auth UI
│   ├── reset-password/    # Password recovery flow
│   ├── layout.tsx         # Root layout and global providers
│   └── page.tsx           # Main Dashboard (Charts, Summaries, Infinite Scroll)
├── public/                # Static assets (Logos, SVGs)
├── middleware.ts          # Route protection and session management
├── tailwind.config.ts     # Tailwind theme and custom utilities
└── package.json           # Dependencies and scripts
```

---

## 💡 Usage Guide

- **Authentication:** Create an account using an email/password or use the "Continue with Google" button.
- **Dashboard Overview:** Upon login, the dashboard fetches your loan data. While data is fetching, custom skeleton screens provide a smooth perceived load time.
- **Adding a Loan:** Click the **+ Add Loan** button in the top navigation bar to log a new principal amount, interest rate, and issuance date.
- **Logging Repayments:** Select an active loan from the list to log partial or full repayments.
- **Tracking & Sorting:** Use the search bar to filter loans by name, or use the dropdown to sort by amount, date, or status. Scroll down to automatically load more records via the intersection observer.
- **Monitor Analytics:** Use the dashboard charts to track your portfolio split and anticipate incoming EMIs over the next 6 months.

---

## 🏆 Best Practices Implemented

- **Security:** Middleware route protection explicitly allows static image files to pass through while keeping application routes locked behind active sessions.
- **Accessibility (a11y):** All forms utilize native `<form>` submission behaviors, `htmlFor` label bindings, explicit `type` attributes, and high-contrast focus rings for keyboard navigability.
- **Performance:** Implemented `useMemo` for heavy financial calculations, `useCallback` for debounced fetching, and an Intersection Observer for DOM-friendly infinite scrolling.

---

## 🗺️ Roadmap

- [ ] Export loan history and repayment reports as PDF/CSV
- [ ] Email/SMS reminders for upcoming EMI due dates
- [ ] Multi-currency support
- [ ] Shareable read-only loan summaries
- [ ] Mobile app (React Native)

Have an idea? [Open an issue](https://github.com/chiragtyagi01/lending-diary/issues) to suggest a feature.

---

## 🤝 Contributing

Contributions are what make the open-source community such an amazing place to learn, inspire, and create. Any contributions you make are **greatly appreciated**.

1. **Fork** the repository.
2. **Create your feature branch:**
   ```bash
   git checkout -b feature/AmazingFeature
   ```
3. **Commit your changes:**
   ```bash
   git commit -m "Add some AmazingFeature"
   ```
4. **Push to the branch:**
   ```bash
   git push origin feature/AmazingFeature
   ```
5. **Open a Pull Request** and describe the changes you've made.

Please make sure to:
- Follow the existing code style and TypeScript conventions.
- Test your changes locally before submitting.
- Keep pull requests focused on a single feature or fix.

Don't forget to ⭐ **star the repo** if you find it helpful — it motivates further development!

---

## 🐛 Found a Bug or Have a Suggestion?

Open an [issue](https://github.com/chiragtyagi01/lending-diary/issues) with details, or reach out directly using the contact info below.

---

## 📬 Contact & Socials

**Chirag Tyagi**

Feel free to connect, follow along with my work, or reach out for collaboration opportunities:

| Platform | Link |
|----------|------|
| 📧 Email | [chiragtyagiofficial@gmail.com](mailto:chiragtyagiofficial@gmail.com) |
| 💻 GitHub | [chiragtyagi01](https://github.com/chiragtyagi01) |
| 💼 LinkedIn | [Chirag Tyagi](https://www.linkedin.com/in/ichiragtyagi/) |
| ✍️ Hashnode (Blog) | [@ChiragTyagi](https://hashnode.com/@ChiragTyagi) |
| 🐦 X (Twitter) | [@I_am_Chirag28](https://x.com/I_am_Chirag28) |

---

## ⭐ Show Your Support

If this project helped you or you simply like it, please consider:

- Giving it a ⭐ on [GitHub](https://github.com/chiragtyagi01/lending-diary)
- Sharing it with others who might find it useful
- Following me on [X](https://x.com/I_am_Chirag28) and [LinkedIn](https://www.linkedin.com/in/ichiragtyagi/) for updates on this and future projects

---

## 📜 License

This project is licensed under the **MIT License** — see the [LICENSE](LICENSE) file for details.

---

<p align="center">Made with ❤️ by <a href="https://github.com/chiragtyagi01">Chirag Tyagi</a></p>
