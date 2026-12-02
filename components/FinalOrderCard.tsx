"use client";

import { useMutation, useQuery } from "@apollo/client/react";
import { Badge, Box, Button, Card, Flex, Heading, IconButton, Stack, Text } from "@chakra-ui/react";
import { ArrowDown, ArrowUp, Crown, Lock, Shuffle, Trophy } from "lucide-react";
import { useMemo, useState } from "react";
import { ErrorAlert } from "@/components/ErrorAlert";
import { NumberTag } from "@/components/NumberTag";
import { ParticipantPhoto } from "@/components/ParticipantPhoto";
import { toaster } from "@/components/Toaster";
import { readApiError } from "@/lib/errors";
import { byRoundOrder, FINAL_ORDER_LOCKED, ORDER_FINALISTS, STAGE } from "@/lib/graphql/judging";
import { PARTICIPANTS, type ParticipantRow } from "@/lib/graphql/participants";
import { useI18n } from "@/lib/i18n";

const VARIABLES = { status: null, search: null, review: "APPROVED" as const };

// The final's order of passage, on the Order page once the admin started the final. The tasfia's
// order (the N°) is fixed by then; the finalists recite in the order set here: the first on the
// list first. Saved with the button; fixed once a finalist drew a final envelope.
export function FinalOrderCard() {
  const stage = useQuery(STAGE);
  if (stage.data?.stage.round !== "FINAL") return null;
  return <FinalOrder />;
}

function FinalOrder() {
  const { tx } = useI18n();
  const list = useQuery(PARTICIPANTS, { variables: VARIABLES });
  const lock = useQuery(FINAL_ORDER_LOCKED, { fetchPolicy: "cache-and-network" });
  const locked = lock.data?.settings.finalOrderLocked ?? false;
  const [save, { loading: saving }] = useMutation(ORDER_FINALISTS, {
    refetchQueries: [{ query: PARTICIPANTS, variables: VARIABLES }, { query: FINAL_ORDER_LOCKED }],
    awaitRefetchQueries: true,
  });
  const [draft, setDraft] = useState<string[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const finalists = useMemo(() => byRoundOrder(list.data?.participants ?? [], "FINAL"), [list.data]);
  const byId = useMemo(() => new Map(finalists.map((p) => [p.id, p])), [finalists]);
  const savedOrder = useMemo(() => finalists.map((p) => p.id), [finalists]);
  // The draft, minus anyone no longer a finalist, plus any finalist it misses (at the end).
  const order = useMemo(() => {
    if (!draft || locked) return savedOrder;
    const kept = draft.filter((id) => byId.has(id));
    return [...kept, ...savedOrder.filter((id) => !kept.includes(id))];
  }, [draft, savedOrder, byId, locked]);
  const neverSaved = finalists.length > 0 && finalists.every((p) => p.finalOrder === null);
  const dirty = !locked && (order.some((id, i) => savedOrder[i] !== id) || (draft !== null && neverSaved));

  const rows = order.map((id) => byId.get(id)).filter((p): p is ParticipantRow => Boolean(p));

  function move(from: number, to: number) {
    if (to < 0 || to >= order.length) return;
    const next = [...order];
    const [id] = next.splice(from, 1);
    next.splice(to, 0, id!);
    setDraft(next);
  }

  // Quick arrangements: by tasfia score (ties by N°), or at random.
  function arrange(kind: "bestFirst" | "bestLast" | "random") {
    const byScore = [...finalists].sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
    if (kind === "bestFirst") setDraft(byScore.map((p) => p.id));
    else if (kind === "bestLast") setDraft(byScore.reverse().map((p) => p.id));
    else {
      const ids = finalists.map((p) => p.id);
      for (let i = ids.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [ids[i], ids[j]] = [ids[j]!, ids[i]!];
      }
      setDraft(ids);
    }
  }

  async function onSave() {
    setError(null);
    try {
      await save({ variables: { ids: order } });
      setDraft(null);
      toaster.create({ type: "success", title: tx("The final's order is saved") });
    } catch (err) {
      setError(readApiError(err).message);
    }
  }

  return (
    <Card.Root mb="6" borderTopWidth="3px" borderTopColor="orange.400">
      <Card.Body p={{ base: "5", md: "7" }} gap="4">
        <Flex justify="space-between" align="center" gap="3" wrap="wrap">
          <Flex align="center" gap="2">
            <Box color="orange.500">
              <Crown size={20} aria-hidden />
            </Box>
            <Heading size="md" color="brand.900">
              {tx("Final: order of passage")}
            </Heading>
            <Badge colorPalette="orange" variant="subtle">
              {finalists.length}
            </Badge>
          </Flex>
          {!locked && finalists.length > 1 && (
            <Flex gap="2" wrap="wrap">
              <Button size="sm" variant="outline" onClick={() => arrange("bestFirst")}>
                <Trophy size={15} aria-hidden />
                {tx("Best tasfia score first")}
              </Button>
              <Button size="sm" variant="outline" onClick={() => arrange("bestLast")}>
                <Trophy size={15} aria-hidden />
                {tx("Best tasfia score last")}
              </Button>
              <Button size="sm" variant="outline" onClick={() => arrange("random")}>
                <Shuffle size={15} aria-hidden />
                {tx("At random")}
              </Button>
            </Flex>
          )}
        </Flex>

        {locked ? (
          <Flex px="4" py="3" gap="3" align="center" rounded="lg" bg="bg.subtle" borderWidth="1px" fontSize="sm" color="fg.muted">
            <Box color="brand.700" flexShrink={0}>
              <Lock size={18} aria-hidden />
            </Box>
            <Text>{tx("A finalist has drawn: the final's order is fixed and can no longer change.")}</Text>
          </Flex>
        ) : (
          <Text fontSize="sm" color="fg.muted">
            {tx("Arrange the finalists in the order they will recite in the final, then save. The first on the list recites first. Until you save, they follow their tasfia N°.")}
          </Text>
        )}
        <ErrorAlert message={error ?? (list.error ? readApiError(list.error).message : null)} />

        <Stack gap="1.5">
          {rows.map((p, i) => (
            <Flex key={p.id} align="center" gap="3" px="3" py="2" rounded="lg" borderWidth="1px" bg="bg">
              <Text w="8" textAlign="center" fontWeight="bold" color="orange.600" fontVariantNumeric="tabular-nums" flexShrink={0}>
                {i + 1}
              </Text>
              <ParticipantPhoto path={p.photoUrl} size="thumb" />
              <Box flex="1" minW="0">
                <Flex align="center" gap="2" wrap="wrap">
                  <Text fontWeight="semibold" color="brand.900" truncate>
                    {p.fullName}
                  </Text>
                  <NumberTag number={p.number} />
                </Flex>
                <Text fontSize="xs" color="fg.muted" truncate>
                  {p.institution}
                  {p.score !== null && ` · ${tx("Tasfia")} ${p.score.toFixed(2)}`}
                </Text>
              </Box>
              {!locked && (
                <Flex gap="1" flexShrink={0}>
                  <IconButton aria-label={tx("Move up")} size="xs" variant="ghost" disabled={i === 0} onClick={() => move(i, i - 1)}>
                    <ArrowUp size={14} />
                  </IconButton>
                  <IconButton aria-label={tx("Move down")} size="xs" variant="ghost" disabled={i === rows.length - 1} onClick={() => move(i, i + 1)}>
                    <ArrowDown size={14} />
                  </IconButton>
                </Flex>
              )}
            </Flex>
          ))}
        </Stack>

        {!locked && finalists.length > 0 && (
          <Flex justify="flex-end" gap="2">
            {draft !== null && dirty && (
              <Button variant="ghost" onClick={() => setDraft(null)}>
                {tx("Cancel")}
              </Button>
            )}
            <Button colorPalette="brand" loading={saving} disabled={!dirty && !neverSaved} onClick={onSave}>
              {tx("Save the final's order")}
            </Button>
          </Flex>
        )}
      </Card.Body>
    </Card.Root>
  );
}
