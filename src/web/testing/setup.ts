// Shared test setup. Under heavy parallel load (full test run, slow CI machine) the first render of a page can
// take longer than testing-library's default 1 s for findBy…/waitFor, which made tests fail now and then.
import { afterEach } from 'vitest';
import { configure } from '@testing-library/react';
import { resetSavedSearches } from '../savedSearchStore.ts';

configure({ asyncUtilTimeout: 5000 });

// Saved searches are shared state for the whole page; each test starts without a loaded list.
afterEach(resetSavedSearches);
