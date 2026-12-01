/**
 * /contact-us/ (design spec 3.6, 4.8): what goes where, transcribed from the spec. Block numbers
 * are src/content/pages/contact-us.json's (the spec's r<n>).
 *
 * Themes: #top graphite (the contact sheet: cover, routes and form; nav light) → 01 Credentials
 * paper → 02 Service area limestone → footer. No contact band (this page is the contact) and no
 * sticky bar on the whole page. Not carried over (spec 4.8): r9 (their address, replaced by the
 * site.ts form), the r10 social row (the footer carries it), the r12 Google Maps embed (the static
 * map stands in).
 */
export const contact = {
  /** r2 "Get in Touch with Us": the label line above the H1 */
  eyebrow: 2,
  /** r0 "Contact us!" at --fs-cover, "us!" in orange */
  h1: 0,
  h1Em: 'us!',
  /** r3, the whole paragraph (the LCP) */
  lead: 3,
  /** r1 "Reach Our Expert Team": the form card's H2 */
  heading: 1,
  /** r11: their Zoho contact form */
  form: 11,
  /** The routes' labels: r4 "Phone", r6 "Email", r8 "Address" (License: the homepage's label) */
  routes: { phone: 4, email: 6, address: 8 },
  /** The homepage band's script line (their published slogan, sections/Contact.astro) */
  slogan: ['If you can DREAM it', 'we can BUILD it'] as const,
  /** 02 Service area: label "Service area", H2 home.json b75 */
  area: { title: 'Our Service Area' },
} as const;
