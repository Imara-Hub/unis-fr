"use client";

import { useMutation } from "@apollo/client/react";
import { Field, Stack, Text, Textarea } from "@chakra-ui/react";
import { useState } from "react";
import { toaster } from "@/components/Toaster";
import { readApiError } from "@/lib/errors";
import { APPROVE_PARTICIPANT, REJECT_PARTICIPANT, type ParticipantDetail, type ReviewStatus } from "@/lib/graphql/participants";
import { useI18n } from "@/lib/i18n";

// The admin's decision on a registration, shared by the review card (participant page) and the
// buttons under the printable form: approve, or reject with a reason the person will read.
// onDecided runs after the server accepted the decision.
export function useReviewDecision(p: ParticipantDetail, onDecided?: (decision: ReviewStatus) => void) {
  const { tx } = useI18n();
  const [approveMutation, approving] = useMutation(APPROVE_PARTICIPANT);
  const [rejectMutation, rejecting] = useMutation(REJECT_PARTICIPANT);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [reasonError, setReasonError] = useState<string | undefined>();
  const [error, setError] = useState<string | null>(null);
  // Marked or scored: in the competition, so rejecting is no longer possible. (Being on stage or
  // having drawn locks it too; the server says so with REVIEW_LOCKED.)
  const locked = p.sheetsSubmitted > 0 || p.status !== "PENDING";

  async function approve() {
    setError(null);
    try {
      await approveMutation({ variables: { id: p.id } });
      toaster.create({ type: "success", title: tx("Registration approved"), description: p.fullName });
      onDecided?.("APPROVED");
    } catch (err) {
      setError(readApiError(err).message);
    }
  }

  async function reject() {
    setError(null);
    setReasonError(undefined);
    if (reason.trim().length < 3) {
      setReasonError(tx("Say why, so you can tell the person (at least 3 characters)"));
      return;
    }
    try {
      await rejectMutation({ variables: { id: p.id, reason: reason.trim() } });
      setRejectOpen(false);
      setReason("");
      toaster.create({ type: "success", title: tx("Registration rejected"), description: p.fullName });
      onDecided?.("REJECTED");
    } catch (err) {
      const apiError = readApiError(err);
      // A problem with the reason stays beside it; anything else closes the form and shows above.
      if (apiError.fields.reason) setReasonError(apiError.fields.reason);
      else {
        setRejectOpen(false);
        setError(apiError.message);
      }
    }
  }

  return {
    locked,
    error,
    approve,
    approving: approving.loading,
    reject,
    rejecting: rejecting.loading,
    rejectOpen,
    setRejectOpen,
    reason,
    setReason,
    reasonError,
  };
}

// The reason box, and what a rejection means for the person.
export function RejectReasonField({ decision }: { decision: ReturnType<typeof useReviewDecision> }) {
  const { tx } = useI18n();
  return (
    <Stack gap="3">
      <Field.Root invalid={Boolean(decision.reasonError)}>
        <Field.Label>{tx("Why is this registration rejected?")}</Field.Label>
        <Textarea
          value={decision.reason}
          onChange={(e) => decision.setReason(e.target.value)}
          placeholder={tx("e.g. Older than 29 according to the ID document")}
          maxLength={500}
          rows={3}
          autoFocus
        />
        <Field.HelperText>{tx("Once you publish the decisions, anyone who searches this name on the public check page reads this reason: write it for the person.")}</Field.HelperText>
        <Field.ErrorText>{decision.reasonError}</Field.ErrorText>
      </Field.Root>
      <Text fontSize="xs" color="fg.muted">
        {tx("This person stays registered and cannot register again. If the name or date of birth is wrong, delete the registration instead, so they can register again.")}
      </Text>
    </Stack>
  );
}
