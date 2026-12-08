import { apiClient } from './client.js';

export const authApi = {
  register: (payload) => apiClient.post('/auth/register', payload).then((r) => r.data),
  login: (payload) => apiClient.post('/auth/login', payload).then((r) => r.data),
  me: () => apiClient.get('/auth/me').then((r) => r.data),
};

export const usersApi = {
  search: (q = '') => apiClient.get('/users', { params: { q } }).then((r) => r.data),
};

export const conversationsApi = {
  list: () => apiClient.get('/conversations').then((r) => r.data),
  getOne: (id) => apiClient.get(`/conversations/${id}`).then((r) => r.data),
  findOrCreateDirect: (targetUserId) =>
    apiClient.post('/conversations/direct', { targetUserId }).then((r) => r.data),
  createGroup: (payload) => apiClient.post('/conversations/group', payload).then((r) => r.data),
  renameGroup: (id, name) => apiClient.patch(`/conversations/${id}`, { name }).then((r) => r.data),
  addGroupMembers: (id, memberIds) =>
    apiClient.post(`/conversations/${id}/members`, { memberIds }).then((r) => r.data),
  removeGroupMember: (id, userId) =>
    apiClient.delete(`/conversations/${id}/members/${userId}`).then((r) => r.data),
  deleteConversation: (id) => apiClient.delete(`/conversations/${id}`).then((r) => r.data),
  markRead: (id) => apiClient.post(`/conversations/${id}/read`).then((r) => r.data),
  getMessages: (id, { before, limit = 30 } = {}) =>
    apiClient
      .get(`/conversations/${id}/messages`, { params: { before, limit } })
      .then((r) => r.data),
  sendMessage: (id, text, extra = {}) =>
    apiClient.post(`/conversations/${id}/messages`, { text, ...extra }).then((r) => r.data),
  editMessage: (convId, messageId, text) =>
    apiClient.patch(`/conversations/${convId}/messages/${messageId}`, { text }).then((r) => r.data),
  deleteMessage: (convId, messageId) =>
    apiClient.delete(`/conversations/${convId}/messages/${messageId}`).then((r) => r.data),
  sendImageMessage: (id, file, text = '', onUploadProgress) => {
    const formData = new FormData();
    formData.append('image', file);
    if (text) formData.append('text', text);
    return apiClient
      .post(`/conversations/${id}/messages/image`, formData, {
        onUploadProgress,
      })
      .then((r) => r.data);
  },
};
