import '@testing-library/jest-dom/vitest';
import { cleanup, configure } from '@testing-library/react';
import { afterEach } from 'vitest';

// The first render of a file can take over a second when all files run at once on a busy machine;
// the default wait of 1 s then fails a test that is only slow.
configure({ asyncUtilTimeout: 4000 });

afterEach(() => {
  cleanup();
});
