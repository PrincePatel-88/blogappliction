import { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Link, Navigate } from "react-router-dom";
import {
  clearAuthError,
  registerUser,
  selectAuthError,
  selectFieldErrors,
  selectIsAuthenticated,
  selectIsInitializing,
  selectIsLoading,
} from "../features/auth/authSlice";


const inputClass = (hasError) =>
  `w-full rounded-xl border bg-white px-5 py-3.5 text-sm text-slate-900 placeholder-slate-400 shadow-sm outline-none transition focus:ring-4 disabled:cursor-not-allowed disabled:bg-slate-100 ${
    hasError
      ? "border-red-400 focus:border-red-500 focus:ring-red-100"
      : "border-transparent focus:border-[#9a6672] focus:ring-[#9a6672]/20"
  }`;

export default function Signup() {
  const dispatch = useDispatch();

  const isAuthenticated = useSelector(selectIsAuthenticated);
  const isInitializing = useSelector(selectIsInitializing);
  const isLoading = useSelector(selectIsLoading);
  const error = useSelector(selectAuthError);
  const serverErrors = useSelector(selectFieldErrors); 

  
  const [form, setForm] = useState({
    first_name: "",
    last_name: "",
    email: "",
    password: "",
    password2: "",
  });
  const [showPassword, setShowPassword] = useState(false);
  const [clientErrors, setClientErrors] = useState({}); 

 
  useEffect(() => {
    dispatch(clearAuthError());
    return () => dispatch(clearAuthError());
  }, [dispatch]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));

    if (clientErrors[name]) {
      setClientErrors((prev) => ({ ...prev, [name]: undefined }));
    }
  };

 
  const validate = () => {
    const errors = {};
    if (!form.email.trim()) errors.email = "Email is required.";
    if (form.password.length < 8) errors.password = "Password must be at least 8 characters long";
    if (form.password !== form.password2) errors.password2 = "Passwords do not match";
    return errors;
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (isLoading) return;

    const errors = validate();
    setClientErrors(errors);
    if (Object.keys(errors).length > 0) return; 

    dispatch(
      registerUser({
        first_name: form.first_name.trim(),
        last_name: form.last_name.trim(),
        email: form.email.trim(),
        password: form.password,
        password2: form.password2,
      })
    );
  };

  
  const fieldError = (name) => clientErrors[name] || serverErrors[name];

  if (isInitializing) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-50">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-indigo-600 border-t-transparent" />
      </div>
    );
  }


  if (isAuthenticated) {
    return <Navigate to="/" replace />;
  }

  return (
    /* ========== PAGE BACKGROUND ========== */
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-[#c4917b] via-[#a8727c] to-[#8a5466] p-3 sm:p-6 lg:p-10">
      {/* ========== MAIN CARD ========== */}
      <div className="grid w-full max-w-6xl gap-3 rounded-[2rem] bg-[#f3f4f9] p-3 shadow-2xl shadow-[#4a2a36]/40 sm:gap-4 sm:p-4 lg:min-h-[700px] lg:grid-cols-2 lg:gap-6">
        {/* ----- FORM SIDE ----- */}
        <div className="flex items-center justify-center px-3 py-8 sm:px-8 sm:py-10 lg:px-12">
          <div className="w-full max-w-sm">
            <h1 className="text-center text-3xl font-semibold tracking-tight text-slate-900 sm:text-4xl">
              Create Account
            </h1>
            <p className="mt-3 text-center text-sm text-slate-500">Get Started in Seconds</p>

            {error && (
              <div
                role="alert"
                className="mt-6 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
              >
                <svg className="mt-0.5 h-4 w-4 shrink-0" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                  <path
                    fillRule="evenodd"
                    d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-8-4a.75.75 0 01.75.75v3.5a.75.75 0 01-1.5 0v-3.5A.75.75 0 0110 6zm0 8a1 1 0 100-2 1 1 0 000 2z"
                    clipRule="evenodd"
                  />
                </svg>
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-8 space-y-4" noValidate>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="first_name" className="sr-only">
                    First Name
                  </label>
                  <input
                    id="first_name"
                    name="first_name"
                    type="text"
                    autoComplete="given-name"
                    value={form.first_name}
                    onChange={handleChange}
                    disabled={isLoading}
                    aria-invalid={Boolean(fieldError("first_name"))}
                    className={inputClass(fieldError("first_name"))}
                    placeholder="First name"
                  />
                  {fieldError("first_name") && (
                    <p className="mt-1.5 text-xs text-red-600">{fieldError("first_name")}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="last_name" className="sr-only">
                    Last Name
                  </label>
                  <input
                    id="last_name"
                    name="last_name"
                    type="text"
                    autoComplete="family-name"
                    value={form.last_name}
                    onChange={handleChange}
                    disabled={isLoading}
                    aria-invalid={Boolean(fieldError("last_name"))}
                    className={inputClass(fieldError("last_name"))}
                    placeholder="Last name"
                  />
                  {fieldError("last_name") && (
                    <p className="mt-1.5 text-xs text-red-600">{fieldError("last_name")}</p>
                  )}
                </div>
              </div>

              {/* Email */}
              <div>
                <label htmlFor="email" className="sr-only">
                  Email
                </label>
                <input
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  value={form.email}
                  onChange={handleChange}
                  disabled={isLoading}
                  required
                  aria-invalid={Boolean(fieldError("email"))}
                  className={inputClass(fieldError("email"))}
                  placeholder="Email"
                />
                {fieldError("email") && <p className="mt-1.5 text-xs text-red-600">{fieldError("email")}</p>}
              </div>

              {/* Password */}
              <div>
                <label htmlFor="password" className="sr-only">
                  Password
                </label>
                <div className="relative">
                  <input
                    id="password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="new-password"
                    value={form.password}
                    onChange={handleChange}
                    disabled={isLoading}
                    required
                    aria-invalid={Boolean(fieldError("password"))}
                    className={`${inputClass(fieldError("password"))} pr-14`}
                    placeholder="Password (at least 8 characters)"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute inset-y-0 right-0 flex items-center rounded-r-xl px-4 text-slate-400 transition hover:text-[#9a6672] focus:outline-none focus-visible:text-[#9a6672]"
                  >
                    {showPassword ? (
                      <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M2.036 12.322a1.012 1.012 0 010-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178z" />
                        <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                      </svg>
                    ) : (
                      <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M3.98 8.223A10.477 10.477 0 001.934 12C3.226 16.338 7.244 19.5 12 19.5c.993 0 1.953-.138 2.863-.395M6.228 6.228A10.45 10.45 0 0112 4.5c4.756 0 8.773 3.162 10.065 7.498a10.523 10.523 0 01-4.293 5.774M6.228 6.228L3 3m3.228 3.228l3.65 3.65m7.894 7.894L21 21m-3.228-3.228l-3.65-3.65m0 0a3 3 0 10-4.243-4.243m4.242 4.242L9.88 9.88" />
                      </svg>
                    )}
                  </button>
                </div>
                {fieldError("password") && <p className="mt-1.5 text-xs text-red-600">{fieldError("password")}</p>}
              </div>

              {/* Confirm password */}
              <div>
                <label htmlFor="password2" className="sr-only">
                  Confirm Password 
                </label>
                <input
                  id="password2"
                  name="password2"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  value={form.password2}
                  onChange={handleChange}
                  disabled={isLoading}
                  required
                  aria-invalid={Boolean(fieldError("password2"))}
                  className={inputClass(fieldError("password2"))}
                  placeholder="Confirm password"
                />
                {fieldError("password2") && <p className="mt-1.5 text-xs text-red-600">{fieldError("password2")}</p>}
              </div>

              {/* Submit */}
              <button
                type="submit"
                disabled={isLoading || !form.email || !form.password || !form.password2}
                className="mt-2 flex w-full items-center justify-center rounded-xl bg-[#9a6672] px-4 py-4 text-sm font-semibold text-white shadow-xl shadow-[#9a6672]/30 transition hover:bg-[#85535f] focus:outline-none focus-visible:ring-4 focus-visible:ring-[#9a6672]/30 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60 disabled:shadow-none"
              >
                {isLoading ? (
                  <>
                    <span className="mr-2 h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                    Creating Account...
                  </>
                ) : (
                  "Signup"
                )}
              </button>
            </form>

            <p className="mt-8 text-center text-sm text-slate-500">
              Already have an account?{" "}
              <Link to="/login" className="font-semibold text-[#9a6672] transition hover:text-[#85535f]">
                Login
              </Link>
            </p>
          </div>
        </div>

        {/* ----- IMAGE SIDE (top banner on mobile, right side on lg+) ----- */}
        <div className="relative order-first h-48 overflow-hidden rounded-3xl bg-slate-900 sm:h-64 lg:order-last lg:h-auto">
          <img
            src="https://images.unsplash.com/photo-1499750310107-5fef28a66643?w=1600&auto=format&fit=crop&q=80&ixlib=rb-4.1.0&ixid=NHwxMjA3fDA%3D"
            alt=""
            aria-hidden="true"
            className="absolute inset-0 h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#2a1d33]/85 via-[#2a1d33]/20 to-[#2a1d33]/40" />
          <div className="absolute inset-0 bg-[#8a5466]/20 mix-blend-multiply" />

          <div className="relative flex h-full flex-col justify-between p-5 text-white sm:p-7 lg:p-10">
            {/* Brand (change the name to your blog's name) */}
            <Link to="/" className="inline-flex items-center gap-2.5 self-start">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white font-serif text-lg font-bold text-slate-900">
                B
              </span>
              <span className="text-base font-semibold tracking-tight">BlogSpace</span>
            </Link>

            <div>
              <h2 className="font-serif text-2xl font-semibold leading-tight sm:text-3xl lg:text-4xl">
                Start your story today.
              </h2>
              <p className="mt-3 hidden max-w-sm text-sm leading-6 text-white/80 lg:block lg:text-base lg:leading-7">
                Join a community of writers and readers. It takes less than a minute.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}