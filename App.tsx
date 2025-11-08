import { StatusBar } from 'expo-status-bar';
import { 
  StyleSheet, 
  Text, 
  View, 
  FlatList, 
  TouchableOpacity,
  Modal,
  TextInput,
  Alert,
  RefreshControl
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useEffect, useState, useMemo, useCallback } from 'react';
import db, { initDatabase } from './db';

// Interface cho Todo
interface Todo {
  id: number;
  title: string;
  done: number;
  created_at: number;
}

export default function App() {
  const [todos, setTodos] = useState<Todo[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [modalVisible, setModalVisible] = useState(false);
  const [newTodoTitle, setNewTodoTitle] = useState('');
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [editingTodo, setEditingTodo] = useState<Todo | null>(null);
  const [editTodoTitle, setEditTodoTitle] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [isSyncing, setIsSyncing] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  
  // Khởi tạo database
  useEffect(() => {
    initDatabase();
    loadTodos();
  }, []);
  
  // Hàm load danh sách todos từ SQLite
  const loadTodos = useCallback(() => {
    try {
      const allTodos = db.getAllSync<Todo>('SELECT * FROM todos ORDER BY created_at DESC');
      setTodos(allTodos);
      setIsLoading(false);
    } catch (error) {
      console.error('Error loading todos:', error);
      setIsLoading(false);
    }
  }, []);
  
  // Pull to refresh handler
  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    loadTodos();
    setTimeout(() => setRefreshing(false), 500);
  }, [loadTodos]);
  
  // Hàm thêm mới todo
  const addTodo = () => {
    // Validate: title không rỗng
    if (!newTodoTitle.trim()) {
      Alert.alert('Lỗi', 'Vui lòng nhập tiêu đề công việc!');
      return;
    }
    
    try {
      const now = Date.now();
      db.runSync(
        'INSERT INTO todos (title, done, created_at) VALUES (?, ?, ?)',
        [newTodoTitle.trim(), 0, now]
      );
      
      // Reset form và đóng modal
      setNewTodoTitle('');
      setModalVisible(false);
      
      // Refresh list
      loadTodos();
      
      Alert.alert('Thành công', 'Đã thêm công việc mới!');
    } catch (error) {
      console.error('Error adding todo:', error);
      Alert.alert('Lỗi', 'Không thể thêm công việc!');
    }
  };
  
  // Hàm toggle trạng thái hoàn thành
  const toggleTodo = (id: number, currentDone: number) => {
    try {
      const newDone = currentDone === 1 ? 0 : 1;
      db.runSync(
        'UPDATE todos SET done = ? WHERE id = ?',
        [newDone, id]
      );
      
      // Refresh list
      loadTodos();
    } catch (error) {
      console.error('Error toggling todo:', error);
      Alert.alert('Lỗi', 'Không thể cập nhật trạng thái!');
    }
  };
  
  // Hàm mở modal sửa todo
  const openEditModal = (todo: Todo) => {
    setEditingTodo(todo);
    setEditTodoTitle(todo.title);
    setEditModalVisible(true);
  };
  
  // Hàm sửa todo
  const editTodo = () => {
    // Validate: title không rỗng
    if (!editTodoTitle.trim()) {
      Alert.alert('Lỗi', 'Vui lòng nhập tiêu đề công việc!');
      return;
    }
    
    if (!editingTodo) return;
    
    try {
      db.runSync(
        'UPDATE todos SET title = ? WHERE id = ?',
        [editTodoTitle.trim(), editingTodo.id]
      );
      
      // Reset form và đóng modal
      setEditTodoTitle('');
      setEditingTodo(null);
      setEditModalVisible(false);
      
      // Refresh list
      loadTodos();
      
      Alert.alert('Thành công', 'Đã cập nhật công việc!');
    } catch (error) {
      console.error('Error editing todo:', error);
      Alert.alert('Lỗi', 'Không thể cập nhật công việc!');
    }
  };
  
  // Hàm xóa todo với xác nhận
  const deleteTodo = useCallback((id: number, title: string) => {
    Alert.alert(
      'Xác nhận xóa',
      `Bạn có chắc muốn xóa "${title}"?`,
      [
        {
          text: 'Hủy',
          style: 'cancel',
        },
        {
          text: 'Xóa',
          style: 'destructive',
          onPress: () => {
            try {
              db.runSync('DELETE FROM todos WHERE id = ?', [id]);
              loadTodos();
              Alert.alert('Thành công', 'Đã xóa công việc!');
            } catch (error) {
              console.error('Error deleting todo:', error);
              Alert.alert('Lỗi', 'Không thể xóa công việc!');
            }
          },
        },
      ]
    );
  }, []);
  
  // Lọc todos theo search query với useMemo
  const filteredTodos = useMemo(() => {
    if (!searchQuery.trim()) {
      return todos;
    }
    
    return todos.filter(todo =>
      todo.title.toLowerCase().includes(searchQuery.toLowerCase())
    );
  }, [todos, searchQuery]);
  
  // Hàm đồng bộ từ API
  const syncFromAPI = useCallback(async () => {
    setIsSyncing(true);
    
    try {
      const response = await fetch('https://jsonplaceholder.typicode.com/todos');
      
      if (!response.ok) {
        throw new Error('Không thể kết nối đến API');
      }
      
      const apiTodos = await response.json();
      
      // Lấy danh sách title hiện có để check trùng
      const existingTodos = db.getAllSync<Todo>('SELECT * FROM todos');
      const existingTitles = new Set(existingTodos.map(t => t.title.toLowerCase().trim()));
      
      let importedCount = 0;
      const now = Date.now();
      
      // Import 10 todos đầu tiên từ API (để không quá nhiều)
      const todosToImport = apiTodos.slice(0, 10);
      
      for (const apiTodo of todosToImport) {
        const title = apiTodo.title.trim();
        const titleLower = title.toLowerCase();
        
        // Bỏ qua nếu title đã tồn tại
        if (existingTitles.has(titleLower)) {
          continue;
        }
        
        // Map completed từ API sang done (true -> 1, false -> 0)
        const done = apiTodo.completed ? 1 : 0;
        
        try {
          db.runSync(
            'INSERT INTO todos (title, done, created_at) VALUES (?, ?, ?)',
            [title, done, now]
          );
          importedCount++;
          existingTitles.add(titleLower); // Thêm vào set để tránh trùng trong batch
        } catch (error) {
          console.error('Error inserting todo:', error);
        }
      }
      
      // Refresh list
      loadTodos();
      
      setIsSyncing(false);
      Alert.alert(
        'Đồng bộ thành công',
        `Đã import ${importedCount} công việc mới từ API!`
      );
    } catch (error) {
      console.error('Error syncing from API:', error);
      setIsSyncing(false);
      Alert.alert(
        'Lỗi đồng bộ',
        'Không thể kết nối đến API. Vui lòng kiểm tra kết nối mạng và thử lại.'
      );
    }
  }, []);
  
  // Render từng item trong danh sách
  const renderTodoItem = ({ item }: { item: Todo }) => (
    <TouchableOpacity 
      style={styles.todoItem}
      onPress={() => toggleTodo(item.id, item.done)}
      onLongPress={() => openEditModal(item)}
      activeOpacity={0.7}
    >
      <View style={styles.todoContent}>
        <View style={[styles.checkbox, item.done ? styles.checkboxChecked : null]}>
          {item.done ? <Text style={styles.checkmark}>✓</Text> : null}
        </View>
        <View style={styles.todoTextContainer}>
          <Text style={[styles.todoTitle, item.done ? styles.todoDone : null]}>
            {item.title}
          </Text>
          <Text style={styles.todoStatus}>
            {item.done ? 'Hoàn thành' : 'Chưa xong'}
          </Text>
        </View>
        <View style={styles.actionButtons}>
          <TouchableOpacity 
            style={styles.editButton}
            onPress={() => openEditModal(item)}
          >
            <Text style={styles.editButtonText}>✏️</Text>
          </TouchableOpacity>
          <TouchableOpacity 
            style={styles.deleteButton}
            onPress={() => deleteTodo(item.id, item.title)}
          >
            <Text style={styles.deleteButtonText}>🗑️</Text>
          </TouchableOpacity>
        </View>
      </View>
    </TouchableOpacity>
  );
  
  // Empty state component
  const renderEmptyState = () => (
    <View style={styles.emptyContainer}>
      <Text style={styles.emptyText}>📝</Text>
      <Text style={styles.emptyTitle}>Chưa có việc nào</Text>
      <Text style={styles.emptySubtitle}>Nhấn nút + để thêm công việc mới</Text>
    </View>
  );
  
  if (isLoading) {
    return (
      <View style={styles.loadingContainer}>
        <Text style={styles.loadingEmoji}>⏳</Text>
        <Text style={styles.loadingText}>Đang tải dữ liệu...</Text>
      </View>
    );
  }
  
  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="auto" />
      <View style={styles.header}>
        <View>
          <Text style={styles.headerTitle}>Todo Notes</Text>
          <Text style={styles.headerSubtitle}>
            {filteredTodos.length}{searchQuery ? `/${todos.length}` : ''} công việc
          </Text>
        </View>
        <TouchableOpacity 
          style={styles.addButton}
          onPress={() => setModalVisible(true)}
        >
          <Text style={styles.addButtonText}>+</Text>
        </TouchableOpacity>
      </View>
      
      {/* Search Bar & Sync Button */}
      <View style={styles.searchContainer}>
        <TextInput
          style={styles.searchInput}
          placeholder="🔍 Tìm kiếm công việc..."
          value={searchQuery}
          onChangeText={setSearchQuery}
          autoCapitalize="none"
          autoCorrect={false}
        />
        {searchQuery.length > 0 && (
          <TouchableOpacity 
            style={styles.clearButton}
            onPress={() => setSearchQuery('')}
          >
            <Text style={styles.clearButtonText}>✕</Text>
          </TouchableOpacity>
        )}
      </View>
      
      {/* Sync Button */}
      <View style={styles.syncContainer}>
        <TouchableOpacity 
          style={[styles.syncButton, isSyncing && styles.syncButtonDisabled]}
          onPress={syncFromAPI}
          disabled={isSyncing}
        >
          <Text style={styles.syncButtonText}>
            {isSyncing ? '⏳ Đang đồng bộ...' : '🔄 Đồng bộ từ API'}
          </Text>
        </TouchableOpacity>
      </View>
      
      <FlatList
        data={filteredTodos}
        renderItem={renderTodoItem}
        keyExtractor={(item) => item.id.toString()}
        contentContainerStyle={filteredTodos.length === 0 ? styles.emptyList : styles.list}
        ListEmptyComponent={renderEmptyState}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={['#6366F1', '#10B981']}
            tintColor="#6366F1"
            title="Đang làm mới..."
            titleColor="#64748B"
          />
        }
        ListFooterComponent={() => (
          <View style={styles.footer}>
            <Text style={styles.footerText}>
              ✨ Todo Notes App
            </Text>
            <Text style={styles.footerSubtext}>
              Quản lý công việc dễ dàng
            </Text>
          </View>
        )}
      />
      
      {/* Modal thêm mới */}
      <Modal
        animationType="slide"
        transparent={true}
        visible={modalVisible}
        onRequestClose={() => setModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Thêm công việc mới</Text>
            
            <TextInput
              style={styles.input}
              placeholder="Nhập tiêu đề công việc..."
              value={newTodoTitle}
              onChangeText={setNewTodoTitle}
              autoFocus
            />
            
            <View style={styles.modalButtons}>
              <TouchableOpacity 
                style={[styles.button, styles.buttonCancel]}
                onPress={() => {
                  setNewTodoTitle('');
                  setModalVisible(false);
                }}
              >
                <Text style={styles.buttonCancelText}>Hủy</Text>
              </TouchableOpacity>
              
              <TouchableOpacity 
                style={[styles.button, styles.buttonAdd]}
                onPress={addTodo}
              >
                <Text style={styles.buttonAddText}>Thêm</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
      
      {/* Modal sửa */}
      <Modal
        animationType="slide"
        transparent={true}
        visible={editModalVisible}
        onRequestClose={() => setEditModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Sửa công việc</Text>
            
            <TextInput
              style={styles.input}
              placeholder="Nhập tiêu đề công việc..."
              value={editTodoTitle}
              onChangeText={setEditTodoTitle}
              autoFocus
            />
            
            <View style={styles.modalButtons}>
              <TouchableOpacity 
                style={[styles.button, styles.buttonCancel]}
                onPress={() => {
                  setEditTodoTitle('');
                  setEditingTodo(null);
                  setEditModalVisible(false);
                }}
              >
                <Text style={styles.buttonCancelText}>Hủy</Text>
              </TouchableOpacity>
              
              <TouchableOpacity 
                style={[styles.button, styles.buttonAdd]}
                onPress={editTodo}
              >
                <Text style={styles.buttonAddText}>Lưu</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8F9FA',
  },
  loadingContainer: {
    flex: 1,
    backgroundColor: '#F8F9FA',
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingEmoji: {
    fontSize: 64,
    marginBottom: 16,
  },
  loadingText: {
    fontSize: 18,
    color: '#64748B',
    fontWeight: '600',
  },
  header: {
    backgroundColor: '#6366F1',
    padding: 20,
    paddingTop: 50,
    paddingBottom: 20,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    elevation: 4,
  },
  headerTitle: {
    fontSize: 32,
    fontWeight: 'bold',
    color: '#FFFFFF',
    letterSpacing: 0.5,
  },
  headerSubtitle: {
    fontSize: 13,
    color: '#E0E7FF',
    marginTop: 4,
    fontWeight: '500',
  },
  searchContainer: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 16,
    paddingVertical: 16,
    flexDirection: 'row',
    alignItems: 'center',
  },
  searchInput: {
    flex: 1,
    backgroundColor: '#F1F5F9',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 15,
    color: '#334155',
  },
  clearButton: {
    marginLeft: 10,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#F1F5F9',
    justifyContent: 'center',
    alignItems: 'center',
  },
  clearButtonText: {
    fontSize: 18,
    color: '#64748B',
    fontWeight: 'bold',
  },
  syncContainer: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 16,
    paddingBottom: 16,
  },
  syncButton: {
    backgroundColor: '#10B981',
    paddingVertical: 14,
    paddingHorizontal: 20,
    borderRadius: 12,
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'center',
    shadowColor: '#10B981',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  syncButtonDisabled: {
    backgroundColor: '#94A3B8',
    shadowOpacity: 0.1,
  },
  syncButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  list: {
    padding: 16,
    paddingTop: 20,
  },
  emptyList: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingBottom: 60,
  },
  todoItem: {
    backgroundColor: '#FFFFFF',
    padding: 18,
    borderRadius: 16,
    marginBottom: 12,
    shadowColor: '#64748B',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 2,
    borderWidth: 1,
    borderColor: '#F1F5F9',
  },
  todoContent: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  checkbox: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2.5,
    borderColor: '#CBD5E1',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 14,
  },
  checkboxChecked: {
    backgroundColor: '#10B981',
    borderColor: '#10B981',
  },
  checkmark: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: 'bold',
  },
  todoTextContainer: {
    flex: 1,
    marginRight: 8,
  },
  todoTitle: {
    fontSize: 16,
    color: '#1E293B',
    marginBottom: 6,
    fontWeight: '500',
    lineHeight: 22,
  },
  todoDone: {
    textDecorationLine: 'line-through',
    color: '#94A3B8',
  },
  todoStatus: {
    fontSize: 12,
    color: '#64748B',
    fontWeight: '500',
  },
  emptyContainer: {
    alignItems: 'center',
    padding: 40,
  },
  emptyText: {
    fontSize: 72,
    marginBottom: 20,
    opacity: 0.8,
  },
  emptyTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: '#1E293B',
    marginBottom: 10,
  },
  emptySubtitle: {
    fontSize: 15,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 22,
  },
  addButton: {
    backgroundColor: '#FFFFFF',
    width: 56,
    height: 56,
    borderRadius: 28,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#6366F1',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 6,
  },
  addButtonText: {
    color: '#6366F1',
    fontSize: 32,
    fontWeight: 'bold',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalContent: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 28,
    width: '100%',
    maxWidth: 400,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.3,
    shadowRadius: 16,
    elevation: 10,
  },
  modalTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#1E293B',
    marginBottom: 24,
    textAlign: 'center',
  },
  input: {
    borderWidth: 2,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 16,
    fontSize: 16,
    marginBottom: 24,
    color: '#1E293B',
    backgroundColor: '#F8FAFC',
  },
  modalButtons: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
  },
  button: {
    flex: 1,
    padding: 16,
    borderRadius: 12,
    alignItems: 'center',
  },
  buttonCancel: {
    backgroundColor: '#F1F5F9',
  },
  buttonCancelText: {
    color: '#64748B',
    fontSize: 16,
    fontWeight: '700',
  },
  buttonAdd: {
    backgroundColor: '#6366F1',
    shadowColor: '#6366F1',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
    elevation: 4,
  },
  buttonAddText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
  actionButtons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  editButton: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#EEF2FF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  editButtonText: {
    fontSize: 18,
  },
  deleteButton: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#FEE2E2',
    justifyContent: 'center',
    alignItems: 'center',
  },
  deleteButtonText: {
    fontSize: 18,
  },
  footer: {
    paddingVertical: 32,
    paddingBottom: 40,
    alignItems: 'center',
    marginTop: 20,
  },
  footerText: {
    fontSize: 14,
    color: '#94A3B8',
    fontWeight: '600',
    marginBottom: 4,
  },
  footerSubtext: {
    fontSize: 12,
    color: '#CBD5E1',
    fontWeight: '500',
  },
});
