"use client";

import { Input, InputGroup } from "@chakra-ui/react";
import { useState, type ChangeEvent } from "react";
import { FormField } from "@/components/FormField";
import { MailIcon, PasswordInput, PasswordStrength, UserIcon } from "@/components/PasswordInput";
import { readApiError } from "@/lib/errors";
import { useI18n } from "@/lib/i18n";

// A new account's name, email and password (typed twice): the sign-up page (the first admin) and
// an invitation (judges and staff).
export type AccountForm = { name: string; email: string; password: string; confirm: string };

export function useAccountForm() {
  const [form, setForm] = useState<AccountForm>({ name: "", email: "", password: "", confirm: "" });
  const set = (key: keyof AccountForm) => (e: ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [key]: e.target.value }));
  // Not while the second password is still being typed: only once it is as long as the first.
  const confirmMismatch = form.confirm.length >= form.password.length && form.confirm.length > 0 && form.confirm !== form.password;
  // The server's answer when creating the account fails: a message above the form, and the
  // fields it names under each field.
  const { apiError } = useI18n();
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const fail = (err: unknown) => {
    const failure = apiError(readApiError(err));
    setError(failure.message);
    setFieldErrors(failure.fields);
  };
  return { form, set, confirmMismatch, fieldErrors, setFieldErrors, error, setError, fail };
}

export function AccountFields({
  account: { form, set, confirmMismatch, fieldErrors },
}: {
  account: ReturnType<typeof useAccountForm>;
}) {
  const { t } = useI18n();
  return (
    <>
      <FormField label={t.common.fullName} error={fieldErrors.name}>
        <InputGroup startElement={<UserIcon />}>
          <Input autoComplete="name" size="lg" value={form.name} onChange={set("name")} autoFocus />
        </InputGroup>
      </FormField>

      <FormField label={t.common.email} error={fieldErrors.email}>
        <InputGroup startElement={<MailIcon />}>
          <Input type="email" autoComplete="email" size="lg" placeholder={t.common.emailPlaceholder} value={form.email} onChange={set("email")} />
        </InputGroup>
      </FormField>

      <FormField label={t.common.password} error={fieldErrors.password}>
        <PasswordInput autoComplete="new-password" size="lg" value={form.password} onChange={set("password")} />
        {!fieldErrors.password && <PasswordStrength value={form.password} />}
      </FormField>

      <FormField
        label={t.common.repeatPassword}
        error={fieldErrors.confirm ?? (confirmMismatch ? t.common.passwordsDontMatch : undefined)}
        helper={form.confirm && form.confirm === form.password ? t.common.passwordsMatch : undefined}
      >
        <PasswordInput autoComplete="new-password" size="lg" value={form.confirm} onChange={set("confirm")} />
      </FormField>
    </>
  );
}
