"use client";

import { useQuery } from "@apollo/client/react";
import { Button, Card, Flex, Heading, Stack, Text } from "@chakra-ui/react";
import { ErrorAlert } from "@/components/ErrorAlert";
import { RejectReasonField, useReviewDecision } from "@/components/ReviewDecision";
import { ReviewBadge } from "@/components/StatusBadge";
import { formatDateTime } from "@/lib/dates";
import { type ParticipantDetail } from "@/lib/graphql/participants";
import { REGISTRATION_TERMS } from "@/lib/graphql/registration";
import { useI18n } from "@/lib/i18n";

// The admin's decision on a registration: approve it, or reject it with a reason.
// On the participant page and under the printable registration form.
export function ReviewCard({ participant: p }: { participant: ParticipantDetail }) {
  const terms = useQuery(REGISTRATION_TERMS);
  const { tx } = useI18n();

  const current = terms.data?.registrationTerms;
  const d = useReviewDecision(p);
  const { error, locked } = d;

  const termsLine =
    p.termsVersion === null
      ? tx("Registered before terms were asked.")
      : tx("Accepted the terms (version {n}) on {date}.", { n: p.termsVersion, date: formatDateTime(p.termsAcceptedAt ?? p.registeredAt) }) +
        (current && current.version !== p.termsVersion ? ` ${tx("The current terms are version {n}.", { n: current.version })}` : "");
  const waiting = p.review === "PENDING_REVIEW";

  return (
    <Card.Root borderColor={waiting ? "orange.300" : undefined} borderWidth={waiting ? "2px" : "1px"}>
      <Card.Body gap="4">
        <Flex justify="space-between" align="center" gap="3" wrap="wrap">
          <Heading size="md">{tx("Review")}</Heading>
          <ReviewBadge review={p.review} />
        </Flex>

        <Stack gap="1" fontSize="sm">
          {waiting && (
            <Text>{tx("Check the details, the photo and the ID document against the terms, then decide.")}</Text>
          )}
          <Text color="fg.muted">{termsLine}</Text>
          {p.reviewedAt && !waiting && (
            <Text color="fg.muted">
              {p.reviewedBy
                ? tx(p.review === "APPROVED" ? "Approved by {name} on {date}." : "Rejected by {name} on {date}.", {
                    name: p.reviewedBy.name,
                    date: formatDateTime(p.reviewedAt),
                  })
                : tx(p.review === "APPROVED" ? "Approved on {date}." : "Rejected on {date}.", { date: formatDateTime(p.reviewedAt) })}
            </Text>
          )}
          {p.review === "REJECTED" && p.rejectionReason && (
            <Text>
              <Text as="span" fontWeight="semibold">
                {tx("Reason:")}
              </Text>{" "}
              {p.rejectionReason}
            </Text>
          )}
        </Stack>

        {current && (
          <Stack as="details" gap="2" fontSize="sm">
            <Text as="summary" cursor="pointer" color="brand.600" fontWeight="semibold">
              {tx("Read the terms and conditions")}
            </Text>
            <Text whiteSpace="pre-wrap" color="fg.muted" maxH="60" overflowY="auto" p="3" bg="bg.subtle" rounded="md">
              {current.text}
            </Text>
          </Stack>
        )}

        <ErrorAlert message={error} />

        {d.rejectOpen ? (
          <Stack gap="3">
            <RejectReasonField decision={d} />
            <Flex gap="2" wrap="wrap">
              <Button colorPalette="red" onClick={d.reject} loading={d.rejecting}>
                {tx("Reject registration")}
              </Button>
              <Button variant="ghost" onClick={() => d.setRejectOpen(false)}>
                {tx("Cancel")}
              </Button>
            </Flex>
          </Stack>
        ) : (
          <Flex gap="2" wrap="wrap" align="center">
            {p.review !== "APPROVED" && (
              <Button colorPalette="green" onClick={d.approve} loading={d.approving}>
                {p.review === "REJECTED" ? tx("Approve instead") : tx("Approve")}
              </Button>
            )}
            {p.review !== "REJECTED" && !locked && (
              <Button variant="outline" colorPalette="red" onClick={() => d.setRejectOpen(true)}>
                {tx("Reject")}
              </Button>
            )}
            {p.review === "APPROVED" && locked && (
              <Text fontSize="sm" color="fg.muted">
                {tx("Already in the competition: it can no longer be rejected.")}
              </Text>
            )}
          </Flex>
        )}
      </Card.Body>
    </Card.Root>
  );
}
