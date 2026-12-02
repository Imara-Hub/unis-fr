"use client";

import { notFound } from "next/navigation";
import { use } from "react";
import { RoundQuestions, roundOfSlug } from "@/components/RoundQuestions";

// /envelopes/tasfia and /envelopes/final: each round's questions on its own page.
export default function RoundQuestionsPage({ params }: { params: Promise<{ round: string }> }) {
  const round = roundOfSlug(use(params).round);
  if (!round) notFound();
  return <RoundQuestions round={round} />;
}
