/* Staff login. For now it is a demo: any email and password opens the admin.
   The real check (Supabase) replaces handleSubmit's last step later. */
import { useState, type FormEvent } from "react";
import { Eye, EyeOff } from "lucide-react";
import { BrandLogo } from "../layout/AdminSidebar";
import styles from "./AdminLoginPage.module.css";

type AdminLoginPageProps = { onLoggedIn: () => void };

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function AdminLoginPage({ onLoggedIn }: AdminLoginPageProps) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isPasswordVisible, setIsPasswordVisible] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [fieldWithError, setFieldWithError] = useState<"email" | "password" | "">("");

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedEmail = email.trim();
    if (!trimmedEmail) return showError("email", "Enter your email.");
    if (!EMAIL_PATTERN.test(trimmedEmail)) return showError("email", "That email doesn't look right. Please check it.");
    if (!password) return showError("password", "Enter your password.");
    showError("", "");
    onLoggedIn(); // demo: no real check yet
  }

  function showError(field: "email" | "password" | "", message: string) {
    setFieldWithError(field);
    setErrorMessage(message);
    if (field) document.getElementById(`admin-login-${field}`)?.focus();
  }

  const inputClass = (field: "email" | "password") =>
    `${styles["login-input"]} ${fieldWithError === field ? styles["login-input-invalid"] : ""}`;

  return (
    <div className={styles["login-screen"]}>
      <main className={styles["login-card"]}>
        <section className={styles["login-form-side"]}>
          <div className={styles["login-brand"]}>
            <span className={styles["login-brand-badge"]}><BrandLogo /></span>
            <span className={styles["login-brand-text"]}>
              <b>Social Crust</b>
              <small>Admin</small>
            </span>
          </div>

          <div>
            <h1 className={styles["login-title"]}>Staff login</h1>
            <p className={styles["login-intro"]}>Log in to look after orders, tables and the menu.</p>
          </div>

          <p className={styles["login-demo-note"]}>
            <b>Demo mode:</b> logins aren't connected yet, so any email and password will open the admin.
          </p>

          <form className={styles["login-form"]} onSubmit={handleSubmit} noValidate>
            <label className={styles["login-field-label"]} htmlFor="admin-login-email">Email</label>
            <input
              id="admin-login-email"
              className={inputClass("email")}
              type="email"
              inputMode="email"
              autoComplete="username"
              placeholder="you@example.com"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              aria-invalid={fieldWithError === "email"}
              aria-describedby="admin-login-error"
            />

            <label className={styles["login-field-label"]} htmlFor="admin-login-password">Password</label>
            <div className={styles["login-password-wrap"]}>
              <input
                id="admin-login-password"
                className={inputClass("password")}
                type={isPasswordVisible ? "text" : "password"}
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                aria-invalid={fieldWithError === "password"}
                aria-describedby="admin-login-error"
              />
              <button
                type="button"
                className={styles["login-password-toggle"]}
                onClick={() => setIsPasswordVisible((visible) => !visible)}
                aria-label={isPasswordVisible ? "Hide password" : "Show password"}
                aria-pressed={isPasswordVisible}
              >
                {isPasswordVisible ? <EyeOff aria-hidden="true" strokeWidth={1.8} /> : <Eye aria-hidden="true" strokeWidth={1.8} />}
              </button>
            </div>

            <p id="admin-login-error" className={styles["login-error"]} role="alert">{errorMessage}</p>

            <button type="submit" className={styles["login-submit-button"]}>Log in</button>
          </form>

          <p className={styles["login-help-text"]}>Forgot your password? Ask the cafe owner to reset it.</p>
        </section>

        <div className={styles["login-photo-side"]} aria-hidden="true">
          <img src="images/h-pour.jpg" alt="" />
        </div>
      </main>
    </div>
  );
}
