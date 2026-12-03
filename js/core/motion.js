// Whether the reader asks for less motion: animations (the glide of the view, the fade between themes) are then left out.
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
