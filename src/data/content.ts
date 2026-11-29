/**
 * Client copy from levelupcontractor.com.
 * - Testimonials and Ray's quotes are VERBATIM (their punctuation and grammar kept).
 * - FAQ answers: verbatim except obvious typos (noted inline).
 * - Process steps: their titles and descriptions.
 * Source pages are noted for every block. Do not paraphrase testimonials.
 */

export const links = {
  yelp: 'https://www.yelp.com/biz/level-up-contractor-west-hills-3',
  houzz: 'https://www.houzz.com/professionals/general-contractors/level-up-contractor-inc-pfvwus-pf~62173538',
  instagram: 'https://www.instagram.com/levelupcontractor/',
  facebook: 'https://www.facebook.com/levelupcontractor',
  youtube: 'https://www.youtube.com/@levelupcontractorinc938',
  tiktok: 'https://www.tiktok.com/@level_up_contractor',
  maps: 'https://www.google.com/maps/place/6700+Fallbrook+Ave+%23224b,+West+Hills,+CA+91307,+USA',
} as const;

/** Home + About pages (same four reviews on both). Shown with five stars on their site. */
export const testimonials = [
  {
    name: 'Gena F.',
    project: 'Kitchen remodel',
    text: 'After checking different construction companies, our friend recommended Level Up Contractor. Ray showed up and listen to all our concerns and requests. He was friendly, honest, and explained the process. We were amazed when at the next meeting he showed up with an amazing 3D design of our kitchen that we loved. And after the detailed scope of work, there was no doubt that we will hire him to do our project. Thank you for a great job and for being professional. We will recommend you to our friends and relatives as well.',
  },
  {
    name: 'Susan R.',
    project: 'Bathroom remodel',
    text: 'We did a total bathroom demo and remodel. Level Up was professional and did an excellent job. There was a lot of attention paid to the detail of each part of the project. The work was completed on our timeframe and we are very happy with the results.',
  },
  {
    name: 'Erna R.',
    project: 'Kitchen remodel',
    text: 'My husband and I decided to go with Level Up Contractor to do our kitchen remodel, after meeting with several contractors. I want to thank Ray, the owner, for staying super supportive and helpful each step of the way. We love our brand new kitchen and would not have asked for a better turnout. I highly recommend this company!!',
  },
  {
    name: 'Aleksei D.',
    project: 'Bathroom remodel',
    text: 'My friends recommended me Ray’s crew to design and remodel my old bathroom, my main concern was the cost. When I met Ray he explained me everything I had questions for. After negotiating (cause I was on budget) we found acceptable for both of us compensation. Long story short, they basically did what they promised (along the process we stopped and corrected some minors), but anyway it’s normal for this kind of hassle. By the end the guys cleaned everything and even did some extra work for me. If you’re looking for a professional crew for your project look no further Level Up Constructor',
  },
] as const;

/** Ray Kalini, in his own words. */
export const ray = {
  name: 'Ray Kalini',
  title: 'CEO & Founder',
  /** About page, tab "From Ray Kalini, Founder" — verbatim. */
  about:
    'With over a decade of hands-on construction experience, I founded Level Up Contractor with one goal in mind: to elevate the industry and deliver results that exceed expectations. My passion for design and commitment to quality drives me to treat every project like my own home. I’m personally invested in your vision, and I take pride in creating spaces that bring joy and functionality to your everyday life. Let’s bring your dream home to life together—I’m here every step of the way.',
  /** Homepage "Meet the Owner" — verbatim. */
  since: 'I started working in the construction industry in 2011, driven by a passion for design and efficient project management.',
  /** Homepage "Meet the Owner" — verbatim sentence. */
  care: 'At Level Up Contractor, we care for every home as if it was our own and focus on the details that are most important to you and your family.',
} as const;

/** Their 3D-design statements (About page and Our Services page). */
export const threeD = {
  about: 'We offer 3D design renderings to help you visualize your project and make informed decisions.',
  services: 'From 3D designs to permits and final touches, we create spaces that fit your life.',
} as const;

/** Homepage "Our Process" — titles and descriptions as published. */
export const process = [
  { title: 'Consultation', text: 'We listen carefully to your ideas, goals, and budget.' },
  { title: 'Design & Planning', text: 'We create a detailed plan and assist you with material selections.' },
  { title: 'Permits & Approvals', text: 'We handle the paperwork and manage city requirements.' },
  { title: 'Construction', text: 'Our skilled team performs the work with care, cleanliness, and precision.' },
  { title: 'Final Walkthrough', text: 'We ensure your complete satisfaction by reviewing the completed project together.' },
] as const;

/**
 * Homepage FAQ, plus two questions from their ADU and garage-conversion pages (verbatim).
 * Fix: first answer's missing "C" ("osts" → "Costs").
 */
export const faqs: { q: string; a: string }[] = [
  {
    q: 'How much does home remodeling cost in Los Angeles?',
    a: 'Costs vary based on project scope, materials, structural changes, permits, and labor. A bathroom update carries a very different price tag than a full home renovation or ADU build. We provide transparent estimates after reviewing your specific project.',
  },
  {
    q: 'Do I need permits for a remodel in Los Angeles?',
    a: 'For most structural, electrical, plumbing, ADU, and addition work, yes. Permit requirements in LA can be complex, and skipping them creates real problems down the line. We handle the permitting process so you don’t have to figure it out yourself.',
  },
  {
    q: 'What types of projects do you handle?',
    a: 'Kitchen remodels, bathroom renovations, ADU construction, garage conversions, room additions, backyard remodeling, flooring, interior renovations, and whole-home overhauls across Los Angeles.',
  },
  {
    q: 'How long will my remodel take?',
    a: 'A bathroom remodel typically wraps up in a few weeks. Kitchens, ADUs, and larger projects take longer depending on design complexity, material lead times, and permitting. We give you a realistic timeline upfront and keep you updated throughout.',
  },
  /* From their ADU page (adu-contractor-los-angeles), verbatim. */
  {
    q: 'Do I need a permit for an ADU in Los Angeles?',
    a: 'All ADUs require a permit. Level Up Contractor takes care of all the paperwork and deals directly with LADBS for quick approval. With expertise, it can take 4 to 8 weeks to get the permit approved.',
  },
  /* From their garage conversion page (garage-conversion-los-angeles), verbatim. */
  {
    q: 'What if my garage does not meet code?',
    a: 'Our area of expertise is retrofits, upgrading your foundations and utilities, and seamlessly bringing your garage up to code.',
  },
  {
    q: 'Do you work outside of central Los Angeles?',
    a: 'Yes. We serve homeowners across the greater LA area, including Silver Lake, Santa Monica, Burbank, Culver City, Sherman Oaks, West Hollywood, Pasadena, and surrounding communities.',
  },
];

/** Homepage service blurbs (lightly tightened from their homepage copy; no new claims). */
export const services = [
  { key: 'kitchen', title: 'Kitchens', text: 'Customized layouts, cabinets, countertops, lighting, and more to enhance your cooking space.' },
  { key: 'bath', title: 'Bathrooms', text: 'Modern, spa-inspired designs, walk-in showers, and tub-to-shower conversions.' },
  { key: 'adu', title: 'ADUs', text: 'Extra living space or a rental unit in your backyard, from design and permits to the final build.' },
  { key: 'garage', title: 'Garage conversions', text: 'Turn an underused garage into livable space: a guest suite, a home office, or a rental.' },
  { key: 'addition', title: 'Room additions', text: 'Expanding your living space for growing families with home extensions.' },
  { key: 'backyard', title: 'Backyards', text: 'Patios, outdoor kitchens, seating areas and walkways that feel like an extension of your home.' },
] as const;

export const faqSchema = {
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: faqs.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
};
