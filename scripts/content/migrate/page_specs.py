"""Manual edit specification for the WordPress pages (source block indices refer to site2/content/<slug>.json).

Ops:
  ('rep', locator, before, after, rule, kind, note)      exact text replacement (deletion when after == '')
  ('drop', 'blocks[i]', rule, kind, note)                 delete a whole block
  ('dropitem', 'blocks[i].items[j]', rule, kind, note)   delete a list item or FAQ item
  ('dropcol', 'blocks[i]', col, rule, kind, note)        delete a table column
  ('link', 'blocks[i]', link_text, new_href|None, rule, kind, note)  remap (or drop, when None) one link
  ('level', 'blocks[i]', new_level, rule, kind, note)    heading level change
  ('occ', 'blocks[i]', link_text, occurrence)            annotation: which occurrence of the text is linked
  ('hero', media_id, note)                               replacement hero (original excluded)
  ('image', 'blocks[i]', media_id, note)                 replacement image for an image block (original excluded)
Rules: '1' deletion, '2' prices, '3' ranking claims, '4' other companies, '5' narrow fixes, '6' facts, '7' hidden.
"""

FAQ_FIX = ('rep', None, 'Frequently Asked Question', 'Frequently Asked Questions', '5', 'fix-typo',
           'heading lists several questions; singular "Question" is a typo')

SPECS = {
    'about-us': [
        ('link', 'blocks[2]', '__heading__', None, '6', 'drop-link',
         'Ray Kalini heading linked to tel:561-962-2319, a personal number; only (855) 665-0708 may be used'),
        ('drop', 'blocks[4]', 'media', 'drop-image', 'dot-pattern template decoration (dot-img.webp), not a photo'),
        ('rep', 'blocks[9].text', 'top-quality ', '', '3', 'delete-words', 'superlative about the company ("top-quality")'),
        ('rep', 'blocks[10].text', 'using only the best materials and ', '', '3', 'delete-words',
         'superlative about the company ("only the best materials")'),
        ('rep', 'blocks[10].text', ' to ensure the highest quality in every project', '', '3', 'delete-words',
         'superlative about the company ("the highest quality")'),
        ('rep', 'seo.description', 'top-quality ', '', '3', 'delete-words', 'superlative about the company ("top-quality")'),
    ],
    'our-services': [
        ('rep', 'blocks[0].text', 'Our Construction services', 'Our Construction Services', '5', 'fix-typo',
         'capitalization (title case)'),
        ('rep', 'blocks[2].text', 'Consrtuction', 'Construction', '5', 'fix-typo', 'misspelling'),
        ('rep', 'blocks[2].text', 'in los Angeles', 'in Los Angeles', '5', 'fix-typo', 'capitalization'),
        ('rep', 'blocks[3].text', 'offers top construction', 'offers construction', '3', 'delete-words',
         'ranking word "top"'),
    ],
    'adu-contractor-los-angeles': [
        ('rep', 'blocks[0].text', 'Best ADU Builders', 'ADU Builders', '3', 'delete-words', 'ranking word "Best" in the H1'),
        ('rep', 'blocks[7].text', 'As a leading ADU contractor in Los Angeles, ', '', '3', 'delete-words',
         'ranking word "leading"; the phrase cannot stand without it'),
        ('rep', 'blocks[7].text', 'Level Up contractor stands out', 'Level Up Contractor stands out', '5', 'fix-typo',
         'company name capitalization'),
        ('rep', 'blocks[11].text', 'sizes Our solutions', 'sizes. Our solutions', '5', 'fix-typo', 'missing period'),
        ('rep', 'blocks[12].items[3]', 'Projects:Our method', 'Projects: Our method', '5', 'fix-space', 'missing space'),
        ('rep', 'blocks[14].text', 'overview of costs and timelines', 'overview of timelines', '2', 'delete-words',
         'the table no longer lists costs'),
        ('dropcol', 'blocks[15]', 2, '2', 'delete-column', 'the "Estimated Cost Range" column (all prices)'),
        ('rep', 'blocks[16].text', 'These costs include labor, materials, permits, and basic finishes.', '', '2',
         'delete-sentence', 'refers to the deleted cost column'),
        ('rep', 'blocks[21].text', 'Level Up Contructor', 'Level Up Contractor', '5', 'fix-typo', 'misspelled company name'),
        ('rep', 'blocks[26].text', 'neighbourhood', 'neighborhood', '5', 'fix-spelling', 'British to American spelling'),
        ('rep', 'blocks[31].items[3].a', ' plus rental income potential of $2,500+ monthly', '', '2', 'delete-words',
         'rent figure'),
    ],
    'garage-conversion-los-angeles': [
        ('hero', 2550, 'original hero 4545 is a Freepik stock photo; 2550 (adu_gallery-10) is the photo the live site '
                       'uses for its garage-conversion article'),
        ('rep', 'blocks[4].text', 'best-selling ', '', '3', 'delete-words', 'superlative about the company\'s work'),
        ('rep', 'blocks[4].text', ' that rent for up to $1,500/month', '', '2', 'delete-words', 'rent figure'),
        ('rep', 'blocks[4].text',
         'Having been working in the area for over ten years, our projects fully permitted and up to code begin at $100k.',
         '', '2', 'delete-sentence', 'starting price; the sentence cannot stand without it'),
        ('rep', 'blocks[4].text', ', and earn up to $3,000 per month', '', '2', 'delete-words', 'rent figure'),
        ('occ', 'blocks[4]', 'garage', 3),
        ('level', 'blocks[5]', 2, '5', 'heading-level', 'second H1 on the page; demoted to H2 (text unchanged)'),
        ('rep', 'blocks[6].text', 'maximise', 'maximize', '5', 'fix-spelling', 'British to American spelling'),
        ('rep', 'blocks[7].items[2]',
         ', which can bring you $2,500-$4000 a month in neighborhoods like Hollywood, Pasadena and San Fernando Valley',
         '', '2', 'delete-words', 'rent figure'),
        ('rep', 'blocks[8].text',
         'Having successfully completed more than 200 projects since 2015, we have received 5-star reviews for timeliness, '
         'adherence to budget and quality craftsmanship.', '', '6', 'delete-sentence',
         '"since 2015" contradicts "in business since 2011"'),
        ('drop', 'blocks[9]', 'media', 'drop-image', 'Freepik stock photo (4545); an image block, so no replacement'),
        ('drop', 'blocks[39]', '2', 'delete-block', 'every sentence is a price'),
        ('dropcol', 'blocks[40]', 2, '2', 'delete-column', 'the "Cost Range" column (all prices)'),
        ('rep', 'blocks[41].text',
         'Permits generally cost $8,000-$15,000, and utility upgrades may add $15,000-$30,000.', '', '2',
         'delete-sentence', 'prices'),
        ('rep', 'blocks[43].items[2].a', ' for $2,000-$4,000 per month', '', '2', 'delete-words', 'rent figure'),
    ],
    'room-addition-los-angeles': [
        ('rep', 'blocks[10].text', 'level up contractor have', 'Level Up Contractor have', '5', 'fix-typo',
         'company name capitalization'),
        ('rep', 'blocks[40].text', 'Below is an approximate cost breakdown:', '', '2', 'delete-sentence',
         'introduced the deleted price column'),
        ('dropcol', 'blocks[41]', 1, '2', 'delete-column', 'the "Starting Cost (per sq ft)" column (all prices)'),
    ],
    'kitchen-remodeling-los-angeles': [
        ('rep', 'blocks[0].text', 'Premier Kitchen', 'Kitchen', '3', 'delete-words', 'ranking word "Premier" in the H1'),
        ('rep', 'blocks[37].text', 'Here’s a rough price range for 2026:', '', '2', 'delete-sentence',
         'introduced the deleted price list'),
        ('drop', 'blocks[38]', '2', 'delete-block', 'price list'),
        ('rep', 'blocks[44].text',
         'When you are giving your home a facelift, Level Up Remodeling Contractor is the name to trust.', '', '3',
         'delete-sentence', 'ranking claim ("the name to trust")'),
        ('rep', 'blocks[49].items[0].a',
         'Minor refreshes begin at around $20,000, midrange projects cost between $60,000–$110,000 (2026 median) and '
         'luxury remodels go upward of $75,000.', '', '2', 'delete-sentence', 'prices'),
        ('drop', 'blocks[50]', '7', 'delete-block',
         'the tablet/mobile FAQ differs from the desktop FAQ; the desktop version is kept'),
        ('rep', 'seo.description', 'Top-rated kitchen', 'Kitchen', '3', 'delete-words',
         'ranking word "Top-rated" (first letter capitalized after the deletion)'),
    ],
    'bathroom-remodeling-los-angeles': [
        ('rep', 'blocks[5].text', 'top-notch ', '', '3', 'delete-words', 'superlative about the company ("top-notch")'),
        ('rep', 'blocks[8].text',
         'It is our philosophy of great craftsmanship, open communication, and careful project management that has '
         'established us as one of the finest bathroom remodeling contractors in Los Angeles.', '', '3',
         'delete-sentence', 'ranking claim ("one of the finest")'),
        ('drop', 'blocks[17]', '2', 'delete-block', 'introduced the deleted price list'),
        ('drop', 'blocks[18]', '2', 'delete-block', 'price list'),
        ('rep', 'blocks[31].text', 'coordinate the project timeline', 'coordinate the project timeline.', '5',
         'fix-typo', 'missing period'),
        ('rep', 'blocks[37].text', 'Our Others Services', 'Our Other Services', '5', 'fix-typo', '"Others"'),
        ('rep', 'blocks[38].text', 'Beyond our kitchen-remodel specific services, we also', 'We also', '1',
         'delete-words', 'names the wrong service (kitchen) on the bathroom page; first letter capitalized'),
        ('rep', 'blocks[45].items[0].a',
         'Bathroom remodel prices typically range from $15,000 for smaller improvements to $85,000+ for high-end '
         'renovations.', '', '2', 'delete-sentence', 'prices'),
        ('rep', 'blocks[45].items[4].a',
         'Level Up Contractor sets the highest standards of workmanship, transparency, and communication on every job.',
         '', '3', 'delete-sentence', 'ranking claim ("the highest standards"); its homepage link goes with it'),
    ],
    'backyard-remodeling': [
        ('rep', 'blocks[4].text', 'Level Up Contractor is a trusted leader in backyard remodeling in Los Angeles, CA.', '',
         '3', 'delete-sentence', 'ranking claim ("leader"); its homepage link goes with it'),
        ('rep', 'blocks[4].text',
         'Whether you’re interested in adding a patio to the back of your house, designing and installing a custom pool, '
         'or creating an outdoor living space, our professional and licensed team has decades of experience bringing '
         'projects to reality.', '', '6', 'delete-sentence', '"decades of experience" contradicts "since 2011"'),
        ('rep', 'blocks[4].text',
         'Specializing in quality, craftsmanship, and customer satisfaction, Level Up Contractor is the perfect option '
         'for all your Los Angeles backyard remodeling.', '', '3', 'delete-sentence',
         'superlative claim ("the perfect option"); the paragraph is now empty and is removed'),
        ('rep', 'blocks[5].text', 'Why level up contractor', 'Why Level Up Contractor', '5', 'fix-typo',
         'company name capitalization'),
        ('rep', 'blocks[18].text', 'increase it’s usability', 'increase its usability', '5', 'fix-typo', '"it’s" for "its"'),
        ('rep', 'blocks[20].text', 'If you are a homeowner looking for the best, we have', 'We have', '3', 'delete-words',
         'implied ranking claim ("looking for the best, we have"); first letter capitalized'),
        ('rep', 'blocks[20].text',
         'Here at Pool & Patio Designs, we use the highest quality materials, exquisite features and unique designs that '
         'make our outdoor spaces not just beautiful but truly breathtaking.', '', '4', 'delete-sentence',
         'names another company ("Pool & Patio Designs")'),
        ('rep', 'blocks[44].items[0].a',
         'Basic landscaping begins at a few thousand dollars, while larger endeavors such as custom pools or outdoor '
         'kitchens will range from $10,000 to $50,000 or more.', '', '2', 'delete-sentence', 'prices'),
        ('rep', 'blocks[44].items[2].a', 'guarantee you remodel', 'guarantee your remodel', '5', 'fix-typo', '"you" for "your"'),
    ],
    'general-contractor-los-angeles': [
        ('rep', 'seo.title', '#1 General', 'General', '3', 'delete-words', 'ranking claim "#1"'),
        ('rep', 'seo.description', 'Looking for the best general contractor in Los Angeles? ', '', '3', 'delete-sentence',
         'implied ranking claim ("the best general contractor", answered with the company name)'),
        ('rep', 'blocks[8].text', 'We are awise option', 'We are a wise option', '5', 'fix-space', 'missing space'),
        ('link', 'blocks[14]', 'Kitchen remodeling', '/kitchen-remodeling-los-angeles/', '5', 'remap-link',
         '/kitchen-remodeling/ redirects to the kitchen gallery; it now points at the kitchen service page'),
        ('link', 'blocks[14]', 'Bathroom renovations', '/bathroom-remodeling-los-angeles/', '5', 'remap-link',
         '/bathroom-remodeling/ redirects to the bathroom gallery; it now points at the bathroom service page'),
        ('rep', 'blocks[21].text',
         'Apart from general construction, we take pride in offering specialized skills that make us a trusted general '
         'engineering contractor Los Angeles clients can rely on.', '', '6', 'delete-sentence',
         '"general engineering contractor" is CSLB class A; the license is class B (General Building)'),
        ('rep', 'blocks[23].text', 'highest quality ', '', '3', 'delete-words', 'superlative about the company ("highest quality")'),
    ],
    'contact-us': [
        ('link', 'blocks[7]', 'info@levelupcontractor.com', None, '5', 'drop-link',
         'malformed link "tel:info@levelupcontractor.com"; the "Email" heading keeps its mailto: link'),
        ('rep', 'blocks[11].fields[5].text', 'assistance.I acknowledge', 'assistance. I acknowledge', '5', 'fix-space',
         'missing space'),
        ('rep', 'blocks[11].fields[5].text', 'Privacy Policy .', 'Privacy Policy.', '5', 'fix-space',
         'space before the period'),
    ],
    'privacy-policy': [
        ('rep', 'blocks[27].text', 'SMS MessagesPurpose', 'SMS Messages\nPurpose', '5', 'fix-space',
         'missing line break between a title and the next line'),
        ('rep', 'blocks[29].text', 'Terms of Conditions', 'Terms and Conditions', '5', 'fix-typo', '"of" for "and"'),
    ],
    'terms-and-conditions': [
        ('rep', 'blocks[5].text', 'Level Up Contractor INC ,', 'Level Up Contractor INC,', '5', 'fix-space',
         'space before the comma'),
    ],
    'gallery': [
        ('image', 'blocks[4]', 4860, 'card photo 367 (bathroom.webp, 300x200) is stock-looking; 4860 is the bathroom '
                                    'photo the live site uses on its Our Services "Bathroom Remodeling" card'),
    ],
    'bathroom-remodeling-gallery': [
        ('hero', 124, 'original hero 367 (bathroom.webp, 300x200) is stock-looking; 124 is the bathroom service page hero'),
    ],
    'blog': [
        ('hero', 4785, 'original header 983 (Blog-bg) is a stock-looking manor; 4785 is a full-size project photo the '
                       'live site uses on the ADU page, in two galleries and as a blog featured image'),
    ],
}

# Page title fixes (WordPress page titles; not visible copy on the live pages except in the browser tab).
TITLE_FIX = {}  # the extraction already collapsed the double space in "General  Remodeling Gallery"

# Topic words used for generated (neutral, factual) alt text.
TOPIC = {
    'about-us': 'About Us',
    'our-services': 'Our Services',
    'adu-contractor-los-angeles': 'ADU',
    'garage-conversion-los-angeles': 'Garage conversion',
    'room-addition-los-angeles': 'Room addition',
    'kitchen-remodeling-los-angeles': 'Kitchen remodeling',
    'bathroom-remodeling-los-angeles': 'Bathroom remodeling',
    'backyard-remodeling': 'Backyard remodeling',
    'general-contractor-los-angeles': 'General remodeling',
    'gallery': 'Remodeling',
    'adu-gallery': 'ADU',
    'kitchen-remodeling-gallery': 'Kitchen remodeling',
    'bathroom-remodeling-gallery': 'Bathroom remodeling',
    'backyard-remodeling-gallery': 'Backyard remodeling',
    'room-addition-gallery': 'Room addition',
    'general-remodeling-gallery': 'General remodeling',
    'contact-us': 'Contact Us',
    'privacy-policy': 'Privacy Policy',
    'terms-and-conditions': 'Terms and Conditions',
    'blog': 'Blog',
}

SERVICE_PAGES = ['adu-contractor-los-angeles', 'garage-conversion-los-angeles', 'room-addition-los-angeles',
                 'kitchen-remodeling-los-angeles', 'bathroom-remodeling-los-angeles', 'backyard-remodeling',
                 'general-contractor-los-angeles']
PAGES = ['about-us', 'our-services'] + SERVICE_PAGES + ['gallery', 'adu-gallery', 'kitchen-remodeling-gallery',
                                                        'bathroom-remodeling-gallery', 'backyard-remodeling-gallery',
                                                        'room-addition-gallery', 'general-remodeling-gallery',
                                                        'contact-us', 'privacy-policy', 'terms-and-conditions', 'blog']
