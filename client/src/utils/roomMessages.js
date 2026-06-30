export function getRoomStatusMessage(reason, roomId) {
  switch (reason) {
    case 'slam':
      return {
        title: 'Мероприятие завершено',
        text: 'Финальный слэм прошёл — комната закрыта. Спасибо за участие!',
      };
    case 'manual':
      return {
        title: 'Комната удалена',
        text: 'Организатор закрыл комнату. Создайте новую на главной странице.',
      };
    case 'inactivity':
      return {
        title: 'Комната закрыта',
        text: `Комната «${roomId}» удалена из‑за неактивности (не было слов более 2 часов).`,
      };
    case 'invalid_room':
    default:
      return {
        title: 'Комната не найдена',
        text: `Код «${roomId}» не существует или уже закрыт.`,
      };
  }
}
