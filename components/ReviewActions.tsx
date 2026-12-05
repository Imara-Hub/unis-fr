"use client";

import { Button, CloseButton, Dialog, Flex, Portal, Text } from "@chakra-ui/react";
import { Check, X } from "lucide-react";
import { ErrorAlert } from "@/components/ErrorAlert";
import { RejectReasonField, useReviewDecision } from "@/components/ReviewDecision";
import { type ParticipantDetail, type ReviewStatus } from "@/lib/graphql/participants";
import { useI18n } from "@/lib/i18n";

// Just the two decision buttons (under the printable form). Reject asks for the reason in a dialog.
// onDecided runs after the server accepted the decision (to open the next registration).
export function ReviewActions({
  participant: p,
  onDecided,
}: {
  participant: ParticipantDetail;
  onDecided?: (decision: ReviewStatus) => void;
}) {
  const { tx } = useI18n();
  const d = useReviewDecision(p, onDecided);
  const { error, locked } = d;

  return (
    <>
      {error && <ErrorAlert message={error} />}
      <Flex gap="3" justify="center" wrap="wrap" mt={error ? "3" : "0"}>
        {p.review !== "REJECTED" && !locked && (
          <Button size="lg" minW="44" variant="outline" colorPalette="red" bg="white" onClick={() => d.setRejectOpen(true)}>
            <X size={18} aria-hidden />
            {tx("Reject")}
          </Button>
        )}
        {p.review !== "APPROVED" && (
          <Button size="lg" minW="44" colorPalette="green" onClick={d.approve} loading={d.approving}>
            <Check size={18} aria-hidden />
            {p.review === "REJECTED" ? tx("Approve instead") : tx("Approve")}
          </Button>
        )}
        {p.review === "APPROVED" && locked && (
          <Text fontSize="sm" color="fg.muted">
            {tx("Already in the competition: it can no longer be rejected.")}
          </Text>
        )}
      </Flex>

      <Dialog.Root open={d.rejectOpen} onOpenChange={(e) => d.setRejectOpen(e.open)} placement="center" motionPreset="slide-in-bottom">
        <Portal>
          <Dialog.Backdrop />
          <Dialog.Positioner px="4">
            <Dialog.Content>
              <Dialog.Header>
                <Dialog.Title color="brand.900">{tx("Reject registration")}</Dialog.Title>
              </Dialog.Header>
              <Dialog.Body>
                <RejectReasonField decision={d} />
              </Dialog.Body>
              <Dialog.Footer>
                <Button variant="outline" onClick={() => d.setRejectOpen(false)}>
                  {tx("Cancel")}
                </Button>
                <Button colorPalette="red" onClick={d.reject} loading={d.rejecting}>
                  {tx("Reject registration")}
                </Button>
              </Dialog.Footer>
              <Dialog.CloseTrigger asChild>
                <CloseButton size="sm" />
              </Dialog.CloseTrigger>
            </Dialog.Content>
          </Dialog.Positioner>
        </Portal>
      </Dialog.Root>
    </>
  );
}
