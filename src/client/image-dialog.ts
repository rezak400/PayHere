import { $ } from './dom.ts'

let objectUrl = ''
let current: File | undefined

/**
 * Shows the image before saving it. In-app browsers ignore the download attribute,
 * and there the only way to keep an image is to press and hold it.
 */
export function showImage(png: Blob, title: string, fileName: string): void {
  URL.revokeObjectURL(objectUrl)
  objectUrl = URL.createObjectURL(png)
  const file = new File([png], fileName, { type: 'image/png' })
  current = file
  $('#image-title', HTMLElement).textContent = title
  Object.assign($('#image-preview', HTMLImageElement), { src: objectUrl, alt: title })
  Object.assign($('#image-download', HTMLAnchorElement), { href: objectUrl, download: fileName })
  $('#image-share', HTMLElement).hidden = !navigator.canShare?.({ files: [file] })
  $('#image', HTMLDialogElement).showModal()
}

export function bindImageDialog(): void {
  $('#image-share', HTMLElement).addEventListener('click', () => {
    if (current) navigator.share({ files: [current] }).catch(() => undefined)
  })
}
