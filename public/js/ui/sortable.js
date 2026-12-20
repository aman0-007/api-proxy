// Drag-to-reorder for lists, with mouse or touch (pointer events). Dragging starts from a handle.
// Sortable.attach(container, { itemSelector, handleSelector, onReorder(fromIndex, toIndex) })
// Items are moved in the DOM while dragging; onReorder is called once on drop if the position changed.
window.Sortable = {
    attach(container, { itemSelector, handleSelector, onReorder }) {
        if (!container || container.dataset.sortable) return;
        container.dataset.sortable = '1';

        let drag = null; // { item, pointerId, startIndex, startY, active }
        const items = () => [...container.querySelectorAll(itemSelector)];
        const scroller = () => {
            for (let el = container; el && el !== document.body; el = el.parentElement) {
                const style = getComputedStyle(el);
                if (/(auto|scroll)/.test(style.overflowY) && el.scrollHeight > el.clientHeight) return el;
            }
            return document.scrollingElement;
        };

        container.addEventListener('pointerdown', (e) => {
            const handle = e.target.closest(handleSelector);
            if (!handle || !container.contains(handle) || (e.pointerType === 'mouse' && e.button !== 0)) return;
            const item = handle.closest(itemSelector);
            if (!item) return;
            e.preventDefault();
            drag = { item, pointerId: e.pointerId, startIndex: items().indexOf(item), startY: e.clientY, active: false, scrollEl: scroller() };
            handle.setPointerCapture(e.pointerId);
        });

        container.addEventListener('pointermove', (e) => {
            if (!drag || e.pointerId !== drag.pointerId) return;
            if (!drag.active) {
                if (Math.abs(e.clientY - drag.startY) < 4) return;
                drag.active = true;
                drag.item.classList.add('is-dragging');
                container.classList.add('is-sorting');
            }
            // Move the item before the first sibling whose middle is below the pointer
            const siblings = items().filter(el => el !== drag.item);
            const before = siblings.find(el => {
                const r = el.getBoundingClientRect();
                return e.clientY < r.top + r.height / 2;
            });
            if (before) {
                if (drag.item.nextElementSibling !== before) before.before(drag.item);
            } else {
                const last = siblings[siblings.length - 1];
                if (last && last.nextElementSibling !== drag.item) last.after(drag.item);
            }
            // Auto-scroll near the edges of the scrolling area
            const sc = drag.scrollEl;
            const rect = sc === document.scrollingElement ? { top: 0, bottom: window.innerHeight } : sc.getBoundingClientRect();
            if (e.clientY < rect.top + 40) sc.scrollTop -= 12;
            else if (e.clientY > rect.bottom - 40) sc.scrollTop += 12;
        });

        const finish = (e) => {
            if (!drag || e.pointerId !== drag.pointerId) return;
            const { item, startIndex, active } = drag;
            drag = null;
            item.classList.remove('is-dragging');
            container.classList.remove('is-sorting');
            if (!active) return;
            container.classList.add('just-sorted');
            setTimeout(() => container.classList.remove('just-sorted'), 0);
            const endIndex = items().indexOf(item);
            if (endIndex !== startIndex && endIndex !== -1) onReorder(startIndex, endIndex);
        };
        container.addEventListener('pointerup', finish);
        container.addEventListener('pointercancel', finish);
        // A drag shouldn't also count as a click on the item
        container.addEventListener('click', (e) => {
            if (container.classList.contains('just-sorted')) e.stopPropagation();
        }, true);
    },

    // Move an array element (returns a new array)
    move(arr, from, to) {
        const copy = arr.slice();
        const [x] = copy.splice(from, 1);
        copy.splice(to, 0, x);
        return copy;
    }
};
