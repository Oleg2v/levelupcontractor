"""Manual edit specification for the 88 posts. Locators refer to the clean body site2/blog/html/<slug>.html:
body[i] = i-th top-level element; body[i].li[j] = j-th list item. Replacements work on the inner HTML.

Ops:
  ('rep', loc, before, after, rule, kind, note)
  ('drop', 'body[i]', rule, kind, note)            delete a whole element
  ('dropli', 'body[i].li[j]', rule, kind, note)    delete one list item
  ('featured', media_id, note)                      replacement featured image (original excluded)
  ('draft', note)                                   rule 2: cost post that lost its substance
"""

LV = '<a href="https://www.instagram.com/levelupcontractor/?hl=en"><strong>Level Up Contractor</strong></a>'

FAQ_COST = 'delete-faq'

SPECS = {
    # ------------------------------------------------------------------ prices (rule 2)
    'how-to-maximize-roi-with-an-adu-in-los-angeles': [
        ('featured', 2548, 'original 8648 is a promo graphic with "$1,500–$2,500" printed on it; 2548 (finished detached '
                           'ADU) is the photo the live site uses for its ADU-income article'),
        ('rep', 'body[6].li[0]', ' between $1,500 and $2,500 per month in most LA neighborhoods', '', '2', 'delete-words',
         'rent figure'),
        ('drop', 'body[28]', '2', FAQ_COST, 'FAQ "How much does an ADU cost to build in Los Angeles?": the answer is a '
                                           'price range; what is left ("sit at the lower end") has no meaning'),
        ('drop', 'body[29]', '2', FAQ_COST, 'answer of the dropped cost question'),
        ('rep', 'body[33]', 'Most finished ADUs rent between $1,500 and $2,500 per month. ', '', '2', 'delete-sentence',
         'rent figure'),
        ('rep', 'body[33]', ' Stronger markets and better finishes push the number higher.', '', '2', 'delete-sentence',
         '"the number" referred to the deleted rent figure'),
    ],
    'how-to-increase-home-value-with-a-full-remodel-in-los-angeles': [
        ('featured', 1824, 'original 8563 is an AI-looking render; 1824 (whole-home remodel living room) is the photo the '
                           'live site uses on its "General Remodeling" cards'),
        ('drop', 'body[28]', '2', FAQ_COST, 'FAQ "How much does a full home remodel cost in Los Angeles?": price answer'),
        ('drop', 'body[29]', '2', FAQ_COST, 'answer of the dropped cost question ("run considerably higher" has no '
                                           'meaning without the figure)'),
    ],
    'is-a-room-addition-worth-it-in-los-angeles': [
        ('featured', 2467, 'original 8510 is a promo graphic over an AI-looking render; 2467 (finished room addition) is '
                           'in the live room-addition gallery'),
        ('drop', 'body[16]', '2', 'delete-block', 'per-square-foot and total prices; the last sentence ("the higher end of '
                                                 'that range") refers to them'),
        ('drop', 'body[25]', '2', FAQ_COST, 'FAQ "How much does a room addition cost in Los Angeles?": price answer'),
        ('drop', 'body[26]', '2', FAQ_COST, 'answer of the dropped cost question'),
    ],
    'modern-full-home-remodeling-ideas-for-los-angeles-homes': [
        ('featured', 2482, 'original 8476 is a promo collage of AI-looking renders; 2482 (remodeled house entry) is in the '
                           'live general-remodeling gallery'),
        ('drop', 'body[28]', '2', FAQ_COST, 'FAQ "How much does a full home remodel cost in Los Angeles?": price answer'),
        ('drop', 'body[29]', '2', FAQ_COST, 'answer of the dropped cost question'),
    ],
    'the-best-kitchen-flooring-options-for-los-angeles-homes': [
        ('featured', 1819, 'original 8380 is a promo graphic over an AI-looking kitchen; 1819 (finished kitchen, floor '
                           'visible) is the live "Kitchen Remodeling" card photo'),
        ('drop', 'body[33]', '2', FAQ_COST, 'FAQ "How much does kitchen flooring installation cost in Los Angeles?": the '
                                           'answer starts with "$30 per square foot"'),
        ('drop', 'body[34]', '2', FAQ_COST, 'answer of the dropped cost question'),
    ],
    'how-to-plan-a-functional-backyard-remodel-in-los-angeles-a-complete-guide': [
        ('drop', 'body[10]', '2', 'delete-block', 'both sentences are price ranges'),
        ('drop', 'body[33]', '2', FAQ_COST, 'FAQ "How much does a backyard remodel cost in Los Angeles?": price answer'),
        ('drop', 'body[34]', '2', FAQ_COST, 'answer of the dropped cost question'),
    ],
    'best-patio-remodeling-ideas-for-your-los-angeles-home': [
        ('drop', 'body[39]', '2', FAQ_COST, 'FAQ "What does a patio remodel cost in Los Angeles?": price answer'),
        ('drop', 'body[40]', '2', FAQ_COST, 'answer of the dropped cost question'),
        ('rep', 'body[27]', 'cle, an functional', 'clean functional', '5', 'fix-typo', '"cle, an"'),
    ],
    'how-much-does-it-cost-to-convert-a-garage-into-an-adu-in-los-angeles': [
        ('rep', 'seo.description', 'Garage to ADU conversion costs in Los Angeles range from $80K–$150K. ', '', '2',
         'delete-sentence', 'price range in the search description'),
        ('rep', 'body[2]', 'For most Los Angeles homeowners, a <a href="/garage-conversion-los-angeles/">garage</a> to '
                           '<a href="/adu-contractor-los-angeles/">ADU</a> conversion runs between $80,000 and $150,000. ',
         '', '2', 'delete-sentence', 'price range (its two internal links go with it)'),
        ('rep', 'body[2]', 'That number is real and current. ', '', '2', 'delete-sentence',
         'referred to the deleted price'),
        ('rep', 'body[2]', 'It is also a range for good reason because two garages', 'Two garages', '2', 'delete-words',
         'referred to the deleted range; first letter capitalized'),
        ('drop', 'body[23]', '2', 'delete-block', 'rent figure; the other two sentences ("that number", "those rental '
                                                 'rates") refer to it'),
        ('drop', 'body[32]', '2', FAQ_COST, 'FAQ "How much rent can a converted garage generate in LA?": rent figure'),
        ('drop', 'body[33]', '2', FAQ_COST, 'answer of the dropped rent question'),
    ],
    'choosing-a-kitchen-remodel-contractor-in-los-angeles-what-you-need-to-know': [
        ('drop', 'body[19]', '2', 'delete-block', 'dollar figure ("one thousand dollars", the legal deposit cap); the '
                                                 'other two sentences refer to it'),
    ],
    'adu-vs-garage-conversion-in-los-angeles-which-is-better-for-your-property': [
        ('rep', 'body[1]', 'neighbours', 'neighbors', '5', 'fix-spelling', 'British to American spelling'),
        ('drop', 'body[24]', '2', FAQ_COST, 'FAQ "What\'s the average cost of each in Los Angeles right now?": prices'),
        ('drop', 'body[25]', '2', FAQ_COST, 'answer of the dropped cost question'),
    ],
    'how-much-does-home-remodeling-cost-in-los-angeles': [
        ('rep', 'body[5]', 'On average, a kitchen remodel usually lands somewhere between $25,000 and $75,000 if you’re '
                           'keeping it standard, and if you have luxury tastes, expect it to pass $100,000. ', '', '2',
         'delete-sentence', 'prices'),
        ('rep', 'body[5]', 'Bathroom remodels typically run from $15,000 up to $40,000, and bigger spaces with more '
                           'features push that number higher. ', '', '2', 'delete-sentence', 'prices'),
        ('rep', 'body[5]', 'Room additions or extensions range anywhere from $50,000 to $150,000, or sometimes even more, '
                           'while a full home overhaul will set you back $150,000 to $500,000, plus, depending on your '
                           'home’s size and how custom you get. ', '', '2', 'delete-sentence', 'prices'),
        ('draft', 'the post is about cost ("How Much Does Home Remodeling Cost in Los Angeles?") and its only cost '
                  'content was the price list; what is left is general advice, so it is not built until Ray decides'),
    ],
    'essential-questions-to-ask-your-los-angeles-remodeling-contractor': [
        ('rep', 'body[5]', 'In California, any project over $500 requires a license from the <a href="https://www.cslb.ca.gov/">'
                           '<strong>California Contractors State License Board (CSLB)</strong></a>. ', '', '2',
         'delete-sentence', 'dollar figure (and outdated: the threshold is $1,000 since January 1, 2025)'),
    ],
    'los-angeles-home-construction-faq-2026-everything-homeowners-should-know-before-remodeling': [
        ('drop', 'body[12]', '2', 'delete-block', 'introduced the deleted price list (ends with a colon)'),
        ('drop', 'body[13]', '2', 'delete-block', 'price list'),
    ],
    'top-kitchen-design-ideas-for-2026-smart-stylish-and-functional-spaces': [
        ('rep', 'body[48]', ' While mid-range projects in Los Angeles often fall between $40,000–$80,000, your specific '
                            'remodel may be higher or lower depending on the scope and customizations.', '', '2',
         'delete-sentence', 'price range'),
    ],
    'adding-an-adu-to-your-multi-family-property-in-los-angeles-how-to-generate-more-income': [
        ('rep', 'body[34]', ' On average:', '', '2', 'delete-words', 'introduced the deleted price list'),
        ('drop', 'body[35]', '2', 'delete-block', 'price list'),
    ],
    'what-to-know-before-building-an-adu-in-los-angeles': [
        ('rep', 'body[16]', 'On average, building an ADU in LA can cost between $90,000 and $300,000 depending on the size, '
                            'features, and site conditions. ', '', '2', 'delete-sentence', 'price range'),
    ],
    # ------------------------------------------------------------------ ranking claims (rule 3)
    'adu-layout-and-design-tips-for-los-angeles-homeowners-maximize-usable-space': [
        ('rep', 'body[47]', ', the trusted and best contractor in LA,', '', '3', 'delete-words', '"the best contractor in LA"'),
    ],
    'kitchen-remodeling-in-los-angeles-creative-storage-solutions-for-modern-homes': [
        ('rep', 'body[55]', ', the best contractor in LA,', '', '3', 'delete-words', '"the best contractor in LA"'),
    ],
    'remodeling-technologies-in-los-angeles-homes-innovations-transforming-2026-projects': [
        ('rep', 'body[45]', ', the best contractor in LA,', '', '3', 'delete-words', '"the best contractor in LA"'),
    ],
    'small-bathroom-remodeling-in-los-angeles-how-to-get-big-results': [
        ('rep', 'body[46]', ', the best contractor in LA,', '', '3', 'delete-words', '"the best contractor in LA"'),
    ],
    'whole-home-remodel-mistakes-los-angeles-homeowners-should-avoid': [
        ('rep', 'body[60]', f'the best contractor in Los Angeles, {LV}, is here', f'{LV} is here', '3', 'delete-words',
         '"the best contractor in Los Angeles" (and the comma that closed it)'),
    ],
    'interior-remodeling-in-los-angeles-tips-to-maximize-light-and-flow': [
        ('rep', 'body[49]', 'with the best contractor in Los Angeles, <a', 'with <a', '3', 'delete-words',
         '"the best contractor in Los Angeles"'),
    ],
    'how-to-choose-the-most-reliable-adu-contractor-in-los-angeles': [
        ('rep', 'body[39]', ', and to the highest standards', '', '3', 'delete-words', 'superlative about the company'),
    ],
    'adu-builder-los-angeles-how-to-maximize-your-property-value': [
        ('rep', 'body[1]', 'one of the top licensed contractors in Los Angeles and ', '', '3', 'delete-words',
         '"one of the top licensed contractors"'),
        ('rep', 'body[23]', 'Many clients ask for the best contractor for ADU in Los Angeles, and we make sure',
         'We make sure', '3', 'delete-words', 'implied ranking claim ("the best contractor ... and we"); first letter '
                                              'capitalized'),
    ],
    'the-ultimate-guide-to-building-an-adu-in-los-angeles-without-the-stress': [
        ('rep', 'body[18]', ' while still getting the highest quality results', '', '3', 'delete-words',
         'superlative about the company ("the highest quality results")'),
    ],
    'concrete-vs-pavers-what-los-angeles-homeowners-should-know-before-upgrading-their-backyard-or-driveway': [
        ('rep', 'body[26]', ' to ensure your project meets the highest standards', '', '3', 'delete-words',
         'superlative about the company ("the highest standards")'),
    ],
    'top-home-builders-in-los-angeles-why-la-construction-sets-the-standard': [
        ('rep', 'title', 'Top Home Builders', 'Home Builders', '3', 'delete-words',
         'ranking word in the title; the article presents Level Up Contractor as one of these builders'),
        ('rep', 'seo.title', 'Top Home Builders', 'Home Builders', '3', 'delete-words', 'same as the title'),
        ('rep', 'body[11]', ', for example,', '', '3', 'delete-words',
         'placed Level Up Contractor as an example of the "top builders" of the paragraph before'),
    ],
    # ------------------------------------------------------------------ typos, spelling (rule 5), facts (rule 6)
    'planning-a-bathroom-remodel-in-los-angeles-here-is-how-long-it-takes': [
        ('rep', 'body[13]', 'Speciality tile', 'Specialty tile', '5', 'fix-spelling', 'British to American spelling'),
        ('rep', 'body[14]', 'speciality fixtures', 'specialty fixtures', '5', 'fix-spelling', 'British to American spelling'),
    ],
    'how-long-does-a-kitchen-remodel-take-in-los-angeles': [
        ('featured', 4950, 'original 7543 is AI-generated (Gemini_Generated_Image_…); 4950 (finished kitchen) is the '
                           'photo the live site uses for its kitchen-remodeling article'),
        ('rep', 'body[10]', 'remodels,s sit', 'remodels, sit', '5', 'fix-typo', 'stray "s"'),
        ('rep', 'body[21]', 'construction,n not', 'construction, not', '5', 'fix-typo', 'stray "n"'),
        ('rep', 'body[21]', 'kicko,ff is', 'kickoff, is', '5', 'fix-typo', 'misplaced comma inside "kickoff"'),
    ],
    'signs-its-time-to-remodel-your-home-in-los-angeles': [
        ('featured', 4776, 'original 7435 is an AI-looking render; 4776 (whole-home remodel) is the photo the live site '
                           'uses for its full-home-remodel article'),
        ('rep', 'body[40]', 'Noo pressure', 'No pressure', '5', 'fix-typo', '"Noo"'),
    ],
    'after-fire-rebuilding-homes-los-angeles': [
        ('rep', 'body[10].li[0]', 'residue</em>but', 'residue</em> but', '5', 'fix-space', 'missing space'),
        ('rep', 'body[31].li[0]', 'Experience</em></strong> :', 'Experience</em></strong>:', '5', 'fix-space',
         'space before the colon'),
        ('rep', 'body[31].li[1]', 'Solutions :', 'Solutions:', '5', 'fix-space', 'space before the colon'),
        ('rep', 'body[31].li[2]', 'Care :', 'Care:', '5', 'fix-space', 'space before the colon'),
        ('rep', 'body[31].li[3]', 'Local :', 'Local:', '5', 'fix-space', 'space before the colon'),
    ],
    'adu-room-addition-garage-conversions-in-los-angeles-west-hills': [
        ('rep', 'body[23]', 'room additions that fits your', 'room additions that fit your', '5', 'fix-typo',
         'subject-verb agreement ("additions that fits")'),
        ('dropli', 'body[25].li[0]', '6', 'delete-item', '"25+ years of combined experience" does not match the company '
                                                         'facts (in business since 2011; other posts say "over a decade")'),
        ('rep', 'body[25].li[1]', '#1053375)', '#1053375', '5', 'fix-typo', 'stray closing parenthesis'),
    ],
    # ------------------------------------------------------------------ featured images only
    'how-3d-rendering-helps-los-angeles-homeowners-avoid-remodeling-mistakes': [
        ('featured', 2547, 'original 5320 is a 3D render with a third-party watermark ("Amit Ovadia Design"); 2547 shows '
                           'Level Up\'s own stamped plan set (design before construction), from the live ADU gallery'),
    ],
    'see-your-remodel-in-3d-with-level-up-contractor-visualize-your-dream-home-before-construction': [
        ('featured', 2547, 'original 5330 is a 3D render with a third-party watermark ("Amit Ovadia Design"); 2547 shows '
                           'Level Up\'s own stamped plan set (design before construction), from the live ADU gallery'),
    ],
}

# Dead or malformed external links: keep the text, drop the link (rule 5).
DEAD_LINKS = {
    'https://www.energy.ca.gov/programs-and-topics/programs/building-energy-efficiency-standards/title-24':
        'returns 404 (checked Dec 1, 2026)',
}
MALFORMED_PREFIXES = ('ttps://', 'http://3. ', 'http://👉')
# Links to other companies' articles (rule 4).
OTHER_COMPANY_LINKS = {
    'https://rollac.com/r/types-of-patio-covers/': 'a patio-cover company\'s article (Rollac)',
    'https://medium.com/@Built2orderpatiocovers/6-different-types-of-patio-covers-to-know-b86c83b38e60':
        'a patio-cover company\'s article (Built2order Patio Covers)',
}
