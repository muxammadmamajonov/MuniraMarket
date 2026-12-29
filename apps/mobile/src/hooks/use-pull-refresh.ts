import { useState } from 'react';

/**
 * State for a pull-to-refresh control. Only a pull shows the spinner: tying it to the query's
 * `isRefetching` would also push the list down on every background refetch.
 */
export function usePullRefresh(refetch: () => Promise<unknown>) {
  const [refreshing, setRefreshing] = useState(false);
  const onRefresh = () => {
    setRefreshing(true);
    // Query errors surface through the query itself; the spinner just has to stop.
    refetch()
      .catch(() => {})
      .then(() => setRefreshing(false));
  };
  return { refreshing, onRefresh };
}
