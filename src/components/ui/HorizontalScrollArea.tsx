import {
  ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
  type HTMLAttributes,
  type MouseEvent as ReactMouseEvent,
} from 'react';

type HorizontalScrollAreaProps = {
  children: ReactNode;
  className?: string;
  /** Classes extras no container do conteúdo (scroll principal). */
  contentClassName?: string;
} & Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'className'>;

function isInteractiveTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  return Boolean(
    target.closest(
      'a, button, input, select, textarea, label, [role="button"], [role="link"], [contenteditable="true"]',
    ),
  );
}

/**
 * Área com scroll horizontal: barra no topo (sincronizada) + arrastar com o mouse.
 * Usada em tabelas largas em notebook/tablet.
 */
export default function HorizontalScrollArea({
  children,
  className = '',
  contentClassName = '',
  ...rest
}: HorizontalScrollAreaProps) {
  const topRef = useRef<HTMLDivElement>(null);
  const mainRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const syncingRef = useRef(false);
  const dragRef = useRef<{ active: boolean; startX: number; startScroll: number; moved: boolean }>({
    active: false,
    startX: 0,
    startScroll: 0,
    moved: false,
  });

  const [contentWidth, setContentWidth] = useState(0);
  const [canScroll, setCanScroll] = useState(false);
  const [dragging, setDragging] = useState(false);

  const measure = useCallback(() => {
    const main = mainRef.current;
    const content = contentRef.current;
    if (!main || !content) return;
    const width = Math.max(content.scrollWidth, content.offsetWidth);
    setContentWidth(width);
    setCanScroll(width > main.clientWidth + 1);
  }, []);

  useEffect(() => {
    measure();
    const main = mainRef.current;
    const content = contentRef.current;
    if (!main || !content) return;

    const ro = new ResizeObserver(() => measure());
    ro.observe(main);
    ro.observe(content);
    window.addEventListener('resize', measure);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [measure, children]);

  const syncScroll = useCallback((from: 'top' | 'main') => {
    if (syncingRef.current) return;
    const top = topRef.current;
    const main = mainRef.current;
    if (!top || !main) return;
    syncingRef.current = true;
    if (from === 'top') main.scrollLeft = top.scrollLeft;
    else top.scrollLeft = main.scrollLeft;
    requestAnimationFrame(() => {
      syncingRef.current = false;
    });
  }, []);

  const onTopScroll = useCallback(() => syncScroll('top'), [syncScroll]);
  const onMainScroll = useCallback(() => syncScroll('main'), [syncScroll]);

  const onMouseDown = useCallback((e: ReactMouseEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    if (isInteractiveTarget(e.target)) return;
    const main = mainRef.current;
    if (!main || main.scrollWidth <= main.clientWidth + 1) return;

    dragRef.current = {
      active: true,
      startX: e.clientX,
      startScroll: main.scrollLeft,
      moved: false,
    };
    setDragging(true);
    e.preventDefault();
  }, []);

  useEffect(() => {
    function onMove(e: MouseEvent) {
      const drag = dragRef.current;
      const main = mainRef.current;
      if (!drag.active || !main) return;
      const dx = e.clientX - drag.startX;
      if (Math.abs(dx) > 3) drag.moved = true;
      main.scrollLeft = drag.startScroll - dx;
      if (topRef.current) topRef.current.scrollLeft = main.scrollLeft;
    }

    function onUp() {
      if (!dragRef.current.active) return;
      dragRef.current.active = false;
      setDragging(false);
    }

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, []);

  // Evita que um clique após arrastar acione botões da tabela.
  const onClickCapture = useCallback((e: ReactMouseEvent<HTMLDivElement>) => {
    if (dragRef.current.moved) {
      e.preventDefault();
      e.stopPropagation();
      dragRef.current.moved = false;
    }
  }, []);

  return (
    <div className={className} {...rest}>
      {canScroll && (
        <div
          ref={topRef}
          className="horizontal-scroll-top overflow-x-auto overflow-y-hidden"
          onScroll={onTopScroll}
          aria-hidden
        >
          <div style={{ width: contentWidth, height: 1 }} />
        </div>
      )}
      <div
        ref={mainRef}
        className={`overflow-x-auto ${canScroll ? (dragging ? 'cursor-grabbing select-none' : 'cursor-grab') : ''} ${contentClassName}`}
        onScroll={onMainScroll}
        onMouseDown={onMouseDown}
        onClickCapture={onClickCapture}
      >
        <div ref={contentRef}>{children}</div>
      </div>
    </div>
  );
}
