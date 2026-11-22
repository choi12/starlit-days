// 튜토리얼이 가리킬 화면 요소(별 상자, 꾸미기, 할 일 탭 등)를 이름으로 모아 두는 Context. 요소는 ref로 자기를 올려 두고,
// 튜토리얼은 그 요소를 재서 말풍선 꼬리를 정확히 그 가운데로 보낸다
import {
  type ComponentRef,
  createContext,
  type ReactNode,
  use,
  useCallback,
  useRef,
} from 'react';
import type { View } from 'react-native';

// 화면 요소의 ref 값(잴 수 있는 기본 뷰)
export type TargetNode = ComponentRef<typeof View>;

export type TutorialTargetName =
  'stats' | 'decorate' | 'todos-tab' | 'windows' | 'friends-tab' | 'add';

type Targets = {
  register: (name: TutorialTargetName, node: TargetNode | null) => void;
  get: (name: TutorialTargetName) => TargetNode | null;
};

const TutorialTargetsContext = createContext<Targets | null>(null);

export function TutorialTargetsProvider({ children }: { children: ReactNode }) {
  const nodes = useRef(new Map<TutorialTargetName, TargetNode>());
  const register = useCallback(
    (name: TutorialTargetName, node: TargetNode | null) => {
      if (node) nodes.current.set(name, node);
      else nodes.current.delete(name);
    },
    [],
  );
  const get = useCallback(
    (name: TutorialTargetName) => nodes.current.get(name) ?? null,
    [],
  );
  return (
    <TutorialTargetsContext value={{ register, get }}>
      {children}
    </TutorialTargetsContext>
  );
}

// 튜토리얼 밖(테스트, 탭 밖 화면)에서는 올려 두지 않는다
const NONE: Targets = { register: () => {}, get: () => null };

export function useTutorialTargets(): Targets {
  return use(TutorialTargetsContext) ?? NONE;
}

// 요소 하나를 이름으로 올려 두는 ref
export function useTutorialTarget(name: TutorialTargetName) {
  const { register } = useTutorialTargets();
  return useCallback(
    (node: TargetNode | null) => register(name, node),
    [name, register],
  );
}
