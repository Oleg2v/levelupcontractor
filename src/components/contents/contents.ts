/** The contents' contract (design spec 1.7, 2.1). */
export interface ContentsChapter {
  /** The chapter's section id (its anchor) */
  id: string;
  /** '01'… */
  index: string;
  /** The chapter label (spec 9), or an article's H2 text */
  label: string;
}

export interface ContentsProps {
  chapters: ContentsChapter[];
  /** 'Contents'; articles: 'In this article' */
  title: 'Contents' | 'In this article';
}
