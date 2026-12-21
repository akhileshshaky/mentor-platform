
package com.labmentix.mentorplatform.service;

import com.labmentix.mentorplatform.dto.StudentResponse;
import com.labmentix.mentorplatform.entity.User;
import com.labmentix.mentorplatform.enums.UserRole;
import com.labmentix.mentorplatform.repository.UserRepository;
import org.springframework.stereotype.Service;
import java.util.List;

@Service
public class StudentService {

    private final UserRepository userRepository;

    public StudentService(UserRepository userRepository) {
        this.userRepository = userRepository;
    }

    public List<StudentResponse> getAllStudents() {

        List<User> students = userRepository.findByRole(UserRole.STUDENT);

        return students.stream()
                .map(student -> new StudentResponse(
                        student.getId(),
                        student.getName(),
                        student.getEmail()
                ))
                .toList();
    }
}
