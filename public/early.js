// Runs before the first paint, so a saved theme never flashes and saved accounts do not show the welcome screen first.
// The storage names match src/client/store.ts.
(() => {
  const root = document.documentElement
  const read = (name) => {
    try {
      return JSON.parse(localStorage.getItem(name))
    } catch {
      return null
    }
  }
  root.dataset.theme = read('pay:theme') || (matchMedia('(prefers-color-scheme: dark)').matches ? 'night' : 'pink')
  root.classList.toggle('returning', read('pay:accounts') !== null)
  const desk = getComputedStyle(root).getPropertyValue('--desk').trim()
  if (desk) document.querySelector('meta[name=theme-color]').content = desk
})()
