"use client";

import { useQuery } from "@apollo/client/react";
import { Text } from "@chakra-ui/react";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { slugOfRound } from "@/components/RoundQuestions";
import { STAGE } from "@/lib/graphql/judging";
import { useI18n } from "@/lib/i18n";

// "Questions" in the menu: the questions of the round on stage (the tasfia, then the final once
// the admin starts it). Each round has its own page: /envelopes/tasfia and /envelopes/final.
export default function EnvelopesPage() {
  const stage = useQuery(STAGE);
  const router = useRouter();
  const { tx } = useI18n();
  const round = stage.data?.stage.round ?? (stage.error ? "TASFIA" : null);

  useEffect(() => {
    if (round) router.replace(`/envelopes/${slugOfRound(round)}`);
  }, [round, router]);

  return <Text color="fg.muted">{tx("Loading…")}</Text>;
}
