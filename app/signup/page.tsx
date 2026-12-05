"use client";

import { useApolloClient, useMutation, useQuery } from "@apollo/client/react";
import { Button, Stack } from "@chakra-ui/react";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { AuthCard, FullPageSpinner } from "@/components/AuthCard";
import { ErrorAlert } from "@/components/ErrorAlert";
import { AccountFields, useAccountForm } from "@/components/AccountFields";
import { GoogleSignIn } from "@/components/GoogleSignIn";
import { MIN_PASSWORD_LENGTH } from "@/components/PasswordInput";
import { ServerUnreachable } from "@/components/ServerUnreachable";
import { readApiError } from "@/lib/errors";
import { GREETING } from "@/lib/greeting";
import { useI18n } from "@/lib/i18n";
import { ME, SIGNUP, SIGNUP_OPEN, SIGNUP_WITH_GOOGLE } from "@/lib/graphql/auth";
import { setSessionToken } from "@/lib/sessionToken";
import { setViewedSeason } from "@/lib/season";

// Open only until the first account exists; that first account is the admin. On a fresh install
// every page leads here (see the login page); once the admin exists, this page only redirects to login.
export default function SignupPage() {
  const router = useRouter();
  const client = useApolloClient();
  const { t, apiError } = useI18n();
  const signupOpen = useQuery(SIGNUP_OPEN, { fetchPolicy: "network-only" });
  const [signup, { loading }] = useMutation(SIGNUP, {
    // Not SIGNUP_OPEN: its "closed" answer would redirect this page to login while it goes to the
    // dashboard. Both pages ask it fresh from the server anyway.
    refetchQueries: [{ query: ME }],
    awaitRefetchQueries: true,
  });
  const [signupWithGoogle, { loading: googleLoading }] = useMutation(SIGNUP_WITH_GOOGLE, {
    refetchQueries: [{ query: ME }],
    awaitRefetchQueries: true,
  });
  const busy = loading || googleLoading;
  const closed = signupOpen.data?.signupOpen === false;

  useEffect(() => {
    if (closed && !busy) router.replace("/login");
  }, [closed, busy, router]);

  const account = useAccountForm();
  const { form } = account;
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setFieldErrors({});
    if (form.password !== form.confirm) {
      setFieldErrors({ confirm: t.common.passwordsDontMatch });
      return;
    }
    try {
      const { name, email, password } = form;
      const res = await signup({ variables: { input: { name, email, password } } });
      setSessionToken(res.data?.signup.token);
      setViewedSeason(null);
      await client.clearStore();
      router.replace("/dashboard");
    } catch (err) {
      const failure = apiError(readApiError(err));
      setError(failure.message);
      setFieldErrors(failure.fields);
    }
  }

  async function onGoogle(idToken: string) {
    setError(null);
    setFieldErrors({});
    try {
      const res = await signupWithGoogle({ variables: { idToken } });
      setSessionToken(res.data?.signupWithGoogle.token);
      setViewedSeason(null);
      await client.clearStore();
      router.replace("/dashboard");
    } catch (err) {
      setError(apiError(readApiError(err)).message);
    }
  }

  if (signupOpen.loading) return <FullPageSpinner />;

  // No answer from the API is not the same as "closed": say so, and let them retry.
  if (signupOpen.error) {
    return (
      <ServerUnreachable
        message={apiError(readApiError(signupOpen.error)).message}
        onRetry={() => void signupOpen.refetch()}
      />
    );
  }

  // The admin already exists: on the way to login.
  if (!signupOpen.data?.signupOpen) return <FullPageSpinner />;

  return (
    // Same split card as the login page: the illuminated panel beside the form.
    <AuthCard
      panel
      eyebrow={GREETING}
      title={t.signup.title}
      subtitle={t.signup.subtitle}
      footer={t.signup.footer}
    >
      <form onSubmit={onSubmit} noValidate>
        <Stack gap="5">
          <ErrorAlert message={error} />

          <AccountFields account={account} fieldErrors={fieldErrors} />

          <Button
            type="submit"
            colorPalette="brand"
            size="lg"
            loading={busy}
            disabled={!form.name || !form.email || form.password.length < MIN_PASSWORD_LENGTH || form.confirm !== form.password}
          >
            {t.signup.submit}
          </Button>

          <GoogleSignIn onCredential={onGoogle} text="signup_with" disabled={busy} />
        </Stack>
      </form>
    </AuthCard>
  );
}
