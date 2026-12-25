// Máy trạng thái TREE / SCATTER / FOCUS / HEART dùng chung cho cả ba trang.
export class ModeMachine {
  constructor() { this.mode = 'TREE'; this.beforeFocus = 'TREE'; this.beforeHeart = 'TREE'; }

  set(mode) {
    if (mode === this.mode) return;
    if (mode === 'FOCUS') this.beforeFocus = this.mode;
    if (mode === 'HEART') this.beforeHeart = this.mode === 'FOCUS' ? this.beforeFocus : this.mode;
    this.mode = mode;
  }

  apply(event) {
    switch (event.type) {
      case 'pose': if (this.mode !== 'HEART') this.set(event.pose === 'fist' ? 'TREE' : 'SCATTER'); break;
      case 'pinchStart': if (this.mode !== 'HEART') this.set('FOCUS'); break;
      case 'pinchEnd': if (this.mode === 'FOCUS') this.set(this.beforeFocus); break;
      case 'photo': if (this.mode !== 'HEART') this.set('FOCUS'); break;
      case 'photoEnd': if (this.mode === 'FOCUS') this.set(this.beforeFocus); break;
      case 'heartStart': this.set('HEART'); break;
      case 'heartEnd': if (this.mode === 'HEART') this.set(this.beforeHeart); break;
      case 'handsLost':
        if (this.mode === 'FOCUS') this.set(this.beforeFocus);
        else if (this.mode === 'HEART') this.set(this.beforeHeart);
        break;
    }
  }
}
