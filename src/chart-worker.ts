import {chart, type Chart, type ChartInput} from './chart';

interface Scope {
  onmessage: ((event: MessageEvent<ChartInput>) => void) | null;
  postMessage: (result: Chart) => void;
}

const scope = self as unknown as Scope;
scope.onmessage = event => scope.postMessage(chart(event.data));
