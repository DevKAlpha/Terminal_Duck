import { dotsPath } from '../stores/banner';
import {
  crispSide,
  ICON_DOTS,
  ICON_SIZE,
  PIXEL_ICONS,
  type PixelIconName,
} from '../stores/pixelIcons';

/** The drawing of each icon, made once. */
const PATHS = Object.fromEntries(
  Object.entries(PIXEL_ICONS).map(([name, rows]) => [name, dotsPath(rows, '#')]),
) as Record<PixelIconName, string>;

interface PixelIconProps {
  name: PixelIconName;
  /**
   * Side of the icon, in units of the font size, before it is made crisp.
   * Every icon of the app keeps the default: a little smaller than the
   * letter around it, so that it does not weigh more than its words.
   */
  size?: number;
  className?: string;
  /** Tooltip; without it the icon is decoration. */
  title?: string;
}

/**
 * An icon of the app, dot by dot (see `stores/pixelIcons`), in the colour
 * of the text around it. Its side is made crisp (see `crispSide`): with
 * the attributes in em where the web view cannot.
 */
export function PixelIcon({ name, size = ICON_SIZE, className = '', title }: PixelIconProps) {
  const side = `${size}em`;
  return (
    <svg
      viewBox={`0 0 ${ICON_DOTS} ${ICON_DOTS}`}
      width={side}
      height={side}
      shapeRendering="crispEdges"
      fill="currentColor"
      className={`shrink-0 ${className}`}
      style={{ width: crispSide(size), height: crispSide(size) }}
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      {title && <title>{title}</title>}
      <path d={PATHS[name]} />
    </svg>
  );
}
