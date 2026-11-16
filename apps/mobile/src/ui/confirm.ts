// 되돌릴 수 없는 일 앞에 띄우는 확인 창(iOS·Android). 확인을 누르면 true, 취소하거나 닫으면 false
import { Alert } from 'react-native';

export function confirm(
  title: string,
  message: string,
  confirmText: string,
): Promise<boolean> {
  return new Promise((resolve) => {
    Alert.alert(
      title,
      message,
      [
        { text: '취소', style: 'cancel', onPress: () => resolve(false) },
        {
          text: confirmText,
          style: 'destructive',
          onPress: () => resolve(true),
        },
      ],
      // Android에서 창 밖을 눌러 닫을 때
      { cancelable: true, onDismiss: () => resolve(false) },
    );
  });
}
