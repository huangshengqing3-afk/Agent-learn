import type { TFunction } from "i18next";
import { creativeTemplates } from "./templates";
import jobs from "./catalog-portraits/jobs.jpg";
import feynman from "./catalog-portraits/feynman.jpg";
import luxun from "./catalog-portraits/luxun.jpg";
import munger from "./catalog-portraits/munger.jpg";
import musk from "./catalog-portraits/musk.jpg";
import restraint from "./catalog-portraits/restraint.jpg";
import growth from "./catalog-portraits/growth.jpg";
import graham from "./catalog-portraits/graham.jpg";
import negotiation from "./catalog-portraits/negotiation.jpg";
import night from "./project-posters/night-ferry.webp";
import room from "./project-posters/room-tone.webp";
import launch from "./catalog-covers/launch.jpg";
import ad from "./catalog-covers/ad.jpg";
import brief from "./catalog-covers/brief.jpg";

const coverImages = { coffee: launch, sport: ad, skincare: brief };

export function templateCatalog(t: TFunction) {
  return [
    {
      category: "product",
      image: jobs,
      title: t("The Jobs perspective"),
      description: t(
        "Review product trade-offs, first impressions and the launch story.",
      ),
      message: t(
        "Ask about the user and one difficult trade-off. Walk through the first minute of use, suggest one feature to cut and draft a launch line.",
      ),
    },
    {
      category: "product",
      image: feynman,
      title: t("The Feynman perspective"),
      description: t(
        "Break a difficult idea into everyday language and test it with a counterexample.",
      ),
      message: t(
        "Ask which concept I need to explain and to whom. Give an example and a counterexample, then check my explanation.",
      ),
    },
    {
      category: "product",
      image: luxun,
      title: t("The Lu Xun perspective"),
      description: t(
        "Identify empty promises, contradictions and the issue behind a product claim.",
      ),
      message: t(
        "Ask for a product claim. Identify vague promises and rewrite the claim using only facts I provide.",
      ),
    },
    {
      category: "product",
      image: munger,
      title: t("The Munger perspective"),
      description: t(
        "Work backward from failure to test assumptions, incentives and decision quality.",
      ),
      message: t(
        "Ask about my decision and options. Imagine it failed, list three causes and propose a low-cost check for each.",
      ),
    },
    {
      category: "product",
      image: musk,
      title: t("First-principles execution"),
      description: t(
        "Separate hard constraints from inherited habits and choose the shortest useful experiment.",
      ),
      message: t(
        "Ask for goals and constraints. Remove an unnecessary step and design one experiment with a pass criterion.",
      ),
    },
    {
      category: "product",
      image: restraint,
      title: t("Product restraint"),
      description: t(
        "Decide what deserves attention and which features can quietly step aside.",
      ),
      message: t(
        "Ask for a task and its features. Group them into keep, defer and remove, with an example for each trade-off.",
      ),
    },
    {
      category: "product",
      image: growth,
      title: t("Efficient growth"),
      description: t(
        "Find where a growth loop loses users and design an experiment to measure lasting value.",
      ),
      message: t(
        "Ask about acquisition and retention. Find the weakest step and propose an experiment with a metric and stop condition.",
      ),
    },
    {
      category: "product",
      image: graham,
      title: t("The Paul Graham perspective"),
      description: t(
        "Examine an early product through its first users and the problems they already face.",
      ),
      message: t(
        "Ask who my first ten users are. Draft three interview questions and suggest a manual way to test demand.",
      ),
    },
    {
      category: "product",
      image: negotiation,
      title: t("Negotiation and framing"),
      description: t(
        "Map shared interests, prepare an opening offer and rehearse responses to pushback.",
      ),
      message: t(
        "Ask about the counterpart, goal and limits. Draft an opening, two conditional concessions and one response to a hard objection.",
      ),
    },
    {
      category: "interaction",
      image: restraint,
      title: t("Task flow review"),
      description: t(
        "Trace one user task and remove friction from its most difficult step.",
      ),
      message: t(
        "Ask for the user and current steps. Map the main flow, identify friction and draft a shorter flow with error recovery.",
      ),
    },
    {
      category: "interaction",
      image: feynman,
      title: t("Interface feedback"),
      description: t(
        "Write clear feedback for loading, empty, success and error states.",
      ),
      message: t(
        "Ask what action the user takes. Write loading, empty, success and error copy and an action for recovering from failure.",
      ),
    },
    {
      category: "motion",
      image: night,
      title: t("Motion storyboard"),
      description: t(
        "Plan the timing, direction and rhythm of a short motion sequence.",
      ),
      message: t(
        "Ask for a subject, duration and intended feeling. Draft a timed storyboard and a reduced-motion alternative.",
      ),
    },
    {
      category: "development",
      image: room,
      title: t("Implementation breakdown"),
      description: t(
        "Turn a feature into small deliverables with dependencies and acceptance checks.",
      ),
      message: t(
        "Ask for the feature and constraints. Outline small steps in dependency order and give each a testable acceptance criterion.",
      ),
    },
    {
      category: "development",
      image: munger,
      title: t("Edge case review"),
      description: t(
        "Check empty inputs, concurrent changes and interrupted operations before shipping.",
      ),
      message: t(
        "Ask what the feature reads and writes. List likely edge cases, expected behavior and a minimal test for each.",
      ),
    },
    ...creativeTemplates(t).map((item) => ({
      ...item,
      category: "visual",
      image: coverImages[item.cover],
    })),
  ];
}
