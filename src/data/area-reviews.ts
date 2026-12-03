/**
 * The reviews block of their city pages ("Homeowner Feedback", the same on all 18), verbatim, less
 * what does not belong on Level Up's site (docs/migration/content-edits.md):
 *
 * - Eli Revivo's review is of another company ("Energy Star Remodeling", "Udi"): dropped.
 * - Arleen Taylor's is cut by their widget mid-sentence ("The client's satisfaction is top
 *   concern..."): kept up to the last whole sentence.
 *
 * The three are Google reviews (their widget closes with "Read More Google Reviews").
 */
export const areaReviews = {
  title: 'Reviews From Local Remodeling Clients',
  lead: 'Homeowners choose Level Up Contractor inc. when they want a practical plan, clear communication, and a finished room that solves the problem they started with.',
  items: [
    {
      name: 'Arleen Taylor',
      project: 'Google review',
      text: 'Ray and his team just finished a whole house remodel for me. After our initial consultation I knew that this was the company that I could trust. I made the right choice and am very satisfied.',
    },
    {
      name: 'Daniel K',
      project: 'Google review',
      text: "Radik is someone I've known and respected for a long time. He's consistently professional, thoughtful, and someone who takes pride in how he treats people. Even outside of any specific transaction, his integrity, responsiveness, and attention to detail stand out.",
    },
    { name: 'Melina Camin', project: 'Google review', text: 'Great job!! Very professional. Truly recommended' },
  ],
} as const;
