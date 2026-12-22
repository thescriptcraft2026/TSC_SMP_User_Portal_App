

const parseIST = (date?: string) => {
  if (!date) return new Date();
  return new Date(date.replace('Z', ''));
};

export const getContestStatus = (
  startDate?: string,
  endDate?: string,
): 'upcoming' | 'ongoing' | 'completed' => {
  if (!startDate || !endDate) return 'upcoming';

  const now = Date.now();

  if (now < parseIST(startDate).getTime()) {
    return 'upcoming';
  }

  if (now >= parseIST(endDate).getTime()) {
    return 'completed';
  }

  return 'ongoing';
};

export const getDaysLeftFromNow = (endDate?: string) => {
  if (!endDate) return '';

  const now = Date.now();
  const end = parseIST(endDate).getTime();

  const diff = end - now;

  if (diff < 0) return 'Completed';

  const days = Math.ceil(diff / (1000 * 60 * 60 * 24));

  if (days === 0) return 'Ends today';

  return `${days} day${days > 1 ? 's' : ''} left`;
};

export const hasContestStarted = (startDate?: string) => {
  if (!startDate) return false;

  return Date.now() >= parseIST(startDate).getTime();
};

export const hasContestExpired = (endDate?: string) => {
  if (!endDate) return false;

  return Date.now() >= parseIST(endDate).getTime();
};

/**
 * Returns true when a contest payload represents a book/synopsis contest.
 */
export const isBookContestData = (contest: any): boolean => {
  if (!contest) return false;
  const values = [
    contest?.contest_type,
    contest?.contestType,
    contest?.contest_kind,
    contest?.contestKind,
    contest?.content_type,
    contest?.contest_content_type,
    contest?.type,
    contest?.submission_type,
  ].map(value => String(value ?? '').toLowerCase());

  return (
    values.some(value => value === 'book' || value.includes('book')) ||
    Number(
      contest?.book_submission_limit ||
        contest?.max_books ||
        contest?.selection_limit,
    ) > 0 ||
    contest?.is_book_contest === 1 ||
    contest?.is_book_contest === true
  );
};

/**
 * Routes a contest leaderboard, winner, or submission entry to BookDetails / SynopsisDetails
 * for book-contest entries, or ParticipateDetails for standard contest entries.
 */
export const navigateToContestEntry = (
  navigation: any,
  item: any,
  isBookContest = false,
) => {
  const targetContentId = item?.book_id ?? item?.content_id;

  if (targetContentId || isBookContest) {
    const resolvedId = targetContentId ?? item?.id;
    if (!resolvedId) return;

    const contentType = String(
      item?.content_type ?? item?.contentType ?? 'book',
    ).toLowerCase();

    if (contentType === 'synopsis') {
      navigation.navigate('SynopsisDetails', { synopsisId: resolvedId });
    } else {
      navigation.navigate('BookDetails', { bookId: resolvedId });
    }
    return;
  }

  if (!item?.id) return;
  navigation.navigate('ParticipateDetails', { id: item.id });
};