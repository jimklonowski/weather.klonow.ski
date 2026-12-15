<template>
  <!-- "Sunrise trace": the baseline is the horizon, the pulse is the sun. Square, like the rest of
       the suite (the favicons keep their rounded tile: that frame is the OS's). The logo keeps its
       own colors in both modes: it is the app's icon, not part of the page's palette. -->
  <svg
    viewBox="0 0 512 512"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
  >
    <rect
      width="512"
      height="512"
      fill="#06101E"
    />
    <path
      d="M0 128H512M0 256H512M0 384H512M128 0V512M256 0V512M384 0V512"
      fill="none"
      stroke="#12263F"
      stroke-width="6"
    />
    <g
      fill="none"
      stroke="#FFB84D"
      stroke-linecap="round"
      stroke-linejoin="round"
    >
      <path
        d="M40 336H148A108 108 0 0 1 364 336H472M256 196V164M157 237L134 214M355 237L378 214"
        stroke-width="56"
        opacity="0.2"
      />
      <path
        d="M40 336H148A108 108 0 0 1 364 336H472M256 196V164M157 237L134 214M355 237L378 214"
        stroke-width="30"
      />
    </g>
  </svg>
</template>
