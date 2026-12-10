// SVG filters used by the glass material (referenced from CSS as url(#...)).
import { Component } from 'solid-js';

const GlassDefs: Component = () => (
  <svg width="0" height="0" style={{ position: 'absolute', width: '0', height: '0' }} aria-hidden="true">
    <defs>
      {/* Gentle lens-like warp of whatever is behind the glass. */}
      <filter id="g-refract" x="0%" y="0%" width="100%" height="100%" color-interpolation-filters="sRGB">
        <feTurbulence type="fractalNoise" baseFrequency="0.008 0.012" numOctaves="2" seed="11" result="noise" />
        <feGaussianBlur in="noise" stdDeviation="2" result="soft" />
        <feDisplacementMap in="SourceGraphic" in2="soft" scale="38" xChannelSelector="R" yChannelSelector="G" />
      </filter>
    </defs>
  </svg>
);

export default GlassDefs;
