/** Tisućice odvojene točkom: 1300 -> "1.300". */
export const formatNumber = (n: number) => String(n).replace(/\B(?=(\d{3})+$)/g, '.')
