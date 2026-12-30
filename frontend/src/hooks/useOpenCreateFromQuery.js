import { useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';

export function useOpenCreateFromQuery(onOpen) {
  const [searchParams, setSearchParams] = useSearchParams();
  const onOpenRef = useRef(onOpen);
  const handledRef = useRef(false);
  onOpenRef.current = onOpen;

  const requested = searchParams.get('nuevo') === '1';

  useEffect(() => {
    if (!requested) {
      handledRef.current = false;
      return;
    }
    if (handledRef.current) return;

    handledRef.current = true;
    onOpenRef.current?.();

    const next = new URLSearchParams(searchParams);
    next.delete('nuevo');
    setSearchParams(next, { replace: true });
  }, [requested, searchParams, setSearchParams]);
}
