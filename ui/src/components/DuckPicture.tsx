import { dotsPath, duckColours, duckGrid, hatOf, marksOf, type DuckLook } from '../stores/banner';

interface DuckPictureProps {
  /** The colours of the look the duck belongs to; its preset picks the hat. */
  look: DuckLook;
  /** Side of one dot, as a CSS length. */
  dot: string;
}

/**
 * The duck of a look, made of square dots: drawn as shapes, so no line
 * shows between them at any size. The banner and the menu of looks draw
 * the same duck.
 */
export function DuckPicture({ look, dot }: DuckPictureProps) {
  const grid = duckGrid(hatOf(look.preset));
  const colours = duckColours(look);
  const width = grid[0]!.length;
  return (
    <svg
      aria-hidden
      viewBox={`0 0 ${width} ${grid.length}`}
      shapeRendering="crispEdges"
      className="shrink-0"
      style={{ width: `calc(${dot} * ${width})`, height: `calc(${dot} * ${grid.length})` }}
    >
      {marksOf(grid).map((mark) => (
        <path key={mark} d={dotsPath(grid, mark)} style={{ fill: colours[mark] }} />
      ))}
    </svg>
  );
}
